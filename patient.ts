import crypto from 'node:crypto';
import { and, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  activityLogs,
  doctorNotes,
  doctorPatientAssignments,
  doctors,
  environmentalExposures,
  healthAlerts,
  healthReadings,
  medicationLogs,
  medications,
  notifications,
  patients,
  recheckRequests,
  sosEvents,
  symptomCheckins,
  users,
  wearableDevices,
} from '../db/schema.ts';
import {
  SCHEDULED_FOR_REGEX,
  getLocalDateStr,
  getReminderTimes,
  isValidDateStr,
} from '../lib/medicationUtils.ts';
import { hashSecretToken } from '../lib/security.ts';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth.ts';
import { ensureDefaultThresholds, processAndStoreReading } from '../services/alertEngine.ts';
import { getPatientBaselineState } from '../services/baselineEngine.ts';
import {
  checkDueRemindersForPatient,
  getDoctorNameMap,
} from '../services/medicationReminderService.ts';
import { emitToAdmins, emitToDoctor, emitToPatient, emitToUser } from '../services/realtime.ts';
import {
  generateSimulatedTick,
  getSimulationStatus,
  startSimulation,
  stopSimulation,
  type SimulationScenario,
} from '../services/simulator.ts';

const router = Router();
router.use(requireAuth, requireRole('patient'));

const simulationScenarios = [
  'circadian',
  'gradual_deterioration',
  'acute_spike',
  'noisy_artifact',
  'missing_stale',
  'env_mq9_spike',
  'exercise_normal',
  'sleep_rest',
] as const;

function getRangeBounds(range: string | undefined, fromStr?: string, toStr?: string) {
  const now = new Date();
  let start = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  let end = now;

  if (range === 'today') {
    start = new Date(now);
    start.setHours(0, 0, 0, 0);
  } else if (range === '7d') {
    start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  } else if (range === '30d') {
    start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  } else if (range === 'custom' && fromStr) {
    const parsedFrom = new Date(fromStr);
    if (!Number.isNaN(parsedFrom.getTime())) start = parsedFrom;
    if (toStr) {
      const parsedTo = new Date(toStr);
      if (!Number.isNaN(parsedTo.getTime())) {
        parsedTo.setHours(23, 59, 59, 999);
        end = parsedTo;
      }
    }
  }
  return { start, end };
}

async function getAssignedDoctor(patientId: number) {
  const rows = await db
    .select({
      doctorId: doctors.id,
      userId: doctors.userId,
      fullName: users.fullName,
      email: users.email,
      phoneNumber: users.phoneNumber,
      specialization: doctors.specialization,
      hospitalClinic: doctors.hospitalClinic,
      medicalRegNumber: doctors.medicalRegNumber,
      assignedAt: doctorPatientAssignments.assignedAt,
    })
    .from(doctorPatientAssignments)
    .innerJoin(doctors, eq(doctorPatientAssignments.doctorId, doctors.id))
    .innerJoin(users, eq(doctors.userId, users.id))
    .where(
      and(
        eq(doctorPatientAssignments.patientId, patientId),
        eq(doctorPatientAssignments.isActive, true),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

router.get('/dashboard', async (req: AuthRequest, res) => {
  try {
    const patientId = req.dbUser!.patientId;
    if (!patientId) {
      res.status(404).json({ error: 'Patient profile not found.' });
      return;
    }

    const range = typeof req.query['range'] === 'string' ? req.query['range'] : '7d';
    const fromStr = typeof req.query['from'] === 'string' ? req.query['from'] : undefined;
    const toStr = typeof req.query['to'] === 'string' ? req.query['to'] : undefined;
    const { start, end } = getRangeBounds(range, fromStr, toStr);

    // Surface any due medication reminders (deduplicated per user/dose slot) before loading notifications
    await checkDueRemindersForPatient(patientId);

    const [
      patientRows,
      devices,
      readings,
      alerts,
      notifList,
      assignedDoctor,
      notes,
      thresholds,
      baselineState,
      symptoms,
      meds,
      medLogs,
      envExposures,
      rechecks,
      sosList,
    ] = await Promise.all([
      db
        .select({
          id: patients.id,
          userId: patients.userId,
          fullName: users.fullName,
          email: users.email,
          phoneNumber: users.phoneNumber,
          age: patients.age,
          gender: patients.gender,
          emergencyContact: patients.emergencyContact,
          medicalHistory: patients.medicalHistory,
          healthStatus: patients.healthStatus,
        })
        .from(patients)
        .innerJoin(users, eq(patients.userId, users.id))
        .where(eq(patients.id, patientId))
        .limit(1),
      db
        .select({
          id: wearableDevices.id,
          deviceIdentifier: wearableDevices.deviceIdentifier,
          deviceName: wearableDevices.deviceName,
          hardwareType: wearableDevices.hardwareType,
          connectionStatus: wearableDevices.connectionStatus,
          operatingMode: wearableDevices.operatingMode,
          isSimulated: wearableDevices.isSimulated,
          batteryLevel: wearableDevices.batteryLevel,
          firmwareVersion: wearableDevices.firmwareVersion,
          hasPpg: wearableDevices.hasPpg,
          hasImu: wearableDevices.hasImu,
          hasHaptic: wearableDevices.hasHaptic,
          hasSosButton: wearableDevices.hasSosButton,
          loraNodeId: wearableDevices.loraNodeId,
          lastHapticAt: wearableDevices.lastHapticAt,
          lastSosAt: wearableDevices.lastSosAt,
          lastSyncAt: wearableDevices.lastSyncAt,
        })
        .from(wearableDevices)
        .where(eq(wearableDevices.patientId, patientId))
        .orderBy(desc(wearableDevices.createdAt)),
      db
        .select()
        .from(healthReadings)
        .where(
          and(
            eq(healthReadings.patientId, patientId),
            gte(healthReadings.recordedAt, start),
            lte(healthReadings.recordedAt, end),
          ),
        )
        .orderBy(desc(healthReadings.recordedAt))
        .limit(200),
      db
        .select()
        .from(healthAlerts)
        .where(eq(healthAlerts.patientId, patientId))
        .orderBy(desc(healthAlerts.createdAt))
        .limit(35),
      db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, req.dbUser!.id))
        .orderBy(desc(notifications.createdAt))
        .limit(50),
      getAssignedDoctor(patientId),
      db
        .select({
          id: doctorNotes.id,
          note: doctorNotes.note,
          followUpAction: doctorNotes.followUpAction,
          createdAt: doctorNotes.createdAt,
          doctorName: users.fullName,
        })
        .from(doctorNotes)
        .innerJoin(doctors, eq(doctorNotes.doctorId, doctors.id))
        .innerJoin(users, eq(doctors.userId, users.id))
        .where(eq(doctorNotes.patientId, patientId))
        .orderBy(desc(doctorNotes.createdAt))
        .limit(15),
      ensureDefaultThresholds(),
      getPatientBaselineState(patientId),
      db
        .select()
        .from(symptomCheckins)
        .where(eq(symptomCheckins.patientId, patientId))
        .orderBy(desc(symptomCheckins.recordedAt))
        .limit(20),
      db
        .select()
        .from(medications)
        .where(eq(medications.patientId, patientId))
        .orderBy(desc(medications.createdAt)),
      db
        .select()
        .from(medicationLogs)
        .where(eq(medicationLogs.patientId, patientId))
        .orderBy(desc(medicationLogs.createdAt))
        .limit(300),
      db
        .select()
        .from(environmentalExposures)
        .where(eq(environmentalExposures.patientId, patientId))
        .orderBy(desc(environmentalExposures.recordedAt))
        .limit(20),
      db
        .select()
        .from(recheckRequests)
        .where(eq(recheckRequests.patientId, patientId))
        .orderBy(desc(recheckRequests.createdAt))
        .limit(20),
      db
        .select()
        .from(sosEvents)
        .where(eq(sosEvents.patientId, patientId))
        .orderBy(desc(sosEvents.createdAt))
        .limit(15),
    ]);

    const medIdStrings = meds.map((m) => String(m.id));
    const [latestReadingRows, doctorNameMap, historyRows] = await Promise.all([
      db
        .select()
        .from(healthReadings)
        .where(eq(healthReadings.patientId, patientId))
        .orderBy(desc(healthReadings.recordedAt))
        .limit(1),
      getDoctorNameMap(meds.map((m) => m.doctorId)),
      medIdStrings.length > 0
        ? db
            .select({
              id: activityLogs.id,
              targetId: activityLogs.targetId,
              actorRole: activityLogs.actorRole,
              actorName: users.fullName,
              action: activityLogs.action,
              details: activityLogs.details,
              createdAt: activityLogs.createdAt,
            })
            .from(activityLogs)
            .leftJoin(users, eq(activityLogs.actorUserId, users.id))
            .where(
              and(
                eq(activityLogs.targetType, 'medication'),
                inArray(activityLogs.targetId, medIdStrings),
              ),
            )
            .orderBy(desc(activityLogs.createdAt))
            .limit(100)
        : Promise.resolve([]),
    ]);

    const enrichedMeds = meds.map((m) => ({
      ...m,
      doctorName: m.doctorId ? (doctorNameMap.get(m.doctorId) ?? null) : null,
    }));
    const medNameMap = new Map(enrichedMeds.map((m) => [m.id, m.name]));
    const medicationHistoryEvents = historyRows.map((row) => {
      const medIdNum = Number(row.targetId);
      return {
        id: row.id,
        medicationId: Number.isInteger(medIdNum) ? medIdNum : 0,
        medicationName: Number.isInteger(medIdNum) ? (medNameMap.get(medIdNum) ?? null) : null,
        patientId,
        patientName: patientRows[0]?.fullName ?? null,
        actorName:
          row.actorName ??
          (row.actorRole === 'doctor' ? 'Clinician' : row.actorRole === 'patient' ? 'You' : 'System'),
        actorRole: row.actorRole,
        action: row.action,
        details: row.details,
        createdAt: row.createdAt.toISOString(),
      };
    });

    res.json({
      patient: patientRows[0] ?? null,
      latestReading: latestReadingRows[0] ?? null,
      readings: readings.slice().reverse(),
      recentReadings: readings.slice(0, 30),
      devices,
      simulation: getSimulationStatus(patientId),
      alerts,
      notifications: notifList,
      assignedDoctor,
      doctorNotes: notes,
      thresholds,
      baselines: baselineState.baselines,
      baselineEvents: baselineState.events,
      symptoms,
      medications: enrichedMeds,
      medicationLogs: medLogs,
      medicationHistoryEvents,
      environmentalExposures: envExposures,
      recheckRequests: rechecks,
      sosEvents: sosList,
    });
  } catch (error) {
    console.error('Failed to load patient dashboard:', error);
    res.status(500).json({ error: 'Unable to load patient dashboard.' });
  }
});

// Idempotent Offline Sync Queue Batch Processor
router.post('/sync', async (req: AuthRequest, res) => {
  try {
    const patientId = req.dbUser!.patientId!;
    const itemSchema = z.object({
      id: z.string().trim().min(1).max(120),
      kind: z.enum(['health_reading', 'symptom_checkin', 'medication_ack']),
      payload: z.record(z.string(), z.unknown()),
      createdAt: z.string().optional(),
    });
    const batchSchema = z.object({
      items: z.array(itemSchema).max(100),
    });

    const parsed = batchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid offline sync batch payload.' });
      return;
    }

    const syncedIds: string[] = [];
    let deduplicatedCount = 0;
    let readingsSynced = 0;
    let symptomsSynced = 0;
    let medsSynced = 0;

    const assignedDoctor = await getAssignedDoctor(patientId);

    for (const item of parsed.data.items) {
      const p = item.payload;
      if (item.kind === 'health_reading') {
        try {
          const clientObsId =
            typeof p['clientObservationId'] === 'string' && p['clientObservationId'].trim()
              ? p['clientObservationId'].trim()
              : item.id;
          const recordedAtRaw =
            typeof p['recordedAt'] === 'string'
              ? p['recordedAt']
              : item.createdAt && !Number.isNaN(Date.parse(item.createdAt))
                ? new Date(item.createdAt).toISOString()
                : undefined;

          const result = await processAndStoreReading({
            patientId,
            deviceId: typeof p['deviceId'] === 'number' ? p['deviceId'] : null,
            heartRate: Number(p['heartRate'] ?? 74),
            spo2: Number(p['spo2'] ?? 98),
            bodyTemperature: Number(p['bodyTemperature'] ?? 36.7),
            skinTemperature: p['skinTemperature'] !== undefined ? Number(p['skinTemperature']) : null,
            respiratoryRate: p['respiratoryRate'] !== undefined ? Number(p['respiratoryRate']) : null,
            systolicBp: Number(p['systolicBp'] ?? 118),
            diastolicBp: Number(p['diastolicBp'] ?? 76),
            steps: Number(p['steps'] ?? 0),
            activityLevel:
              p['activityLevel'] === 'resting' ||
              p['activityLevel'] === 'light' ||
              p['activityLevel'] === 'moderate' ||
              p['activityLevel'] === 'active'
                ? p['activityLevel']
                : 'resting',
            sleepContext:
              p['sleepContext'] === 'awake_rest' ||
              p['sleepContext'] === 'sleep_rest' ||
              p['sleepContext'] === 'active'
                ? p['sleepContext']
                : undefined,
            sensorSource:
              p['sensorSource'] === 'manual_recheck' ||
              p['sensorSource'] === 'esp32_ppg_imu' ||
              p['sensorSource'] === 'dataset_replay'
                ? p['sensorSource']
                : 'simulated',
            clientObservationId: clientObsId,
            recordedAt: recordedAtRaw,
            isOfflineQueued: true,
            isSimulated: Boolean(p['isSimulated'] ?? true),
            environmentalPm25:
              p['environmentalPm25'] !== undefined && p['environmentalPm25'] !== null
                ? Number(p['environmentalPm25'])
                : null,
            environmentalMq9Ppm:
              p['environmentalMq9Ppm'] !== undefined && p['environmentalMq9Ppm'] !== null
                ? Number(p['environmentalMq9Ppm'])
                : null,
          });
          if ('deduplicated' in result && result.deduplicated) {
            deduplicatedCount++;
          } else {
            readingsSynced++;
          }
          syncedIds.push(item.id);
        } catch (err) {
          console.error(`Offline reading sync skipped for item ${item.id}:`, err);
        }
      } else if (item.kind === 'symptom_checkin') {
        try {
          const clientEventId =
            typeof p['clientEventId'] === 'string' && p['clientEventId'].trim()
              ? p['clientEventId'].trim()
              : item.id;
          const dup = await db
            .select({ id: symptomCheckins.id })
            .from(symptomCheckins)
            .where(
              and(
                eq(symptomCheckins.patientId, patientId),
                eq(symptomCheckins.clientEventId, clientEventId),
              ),
            )
            .limit(1);

          if (dup[0]) {
            deduplicatedCount++;
            syncedIds.push(item.id);
            continue;
          }

          const symptomsArr = Array.isArray(p['symptoms'])
            ? p['symptoms'].map((x) => String(x)).slice(0, 12)
            : ['General check-in'];
          const severity =
            p['severity'] === 'severe' || p['severity'] === 'moderate' ? p['severity'] : 'mild';
          const notes = typeof p['notes'] === 'string' ? p['notes'].slice(0, 800) : null;
          const recordedAt =
            typeof p['recordedAt'] === 'string' && !Number.isNaN(Date.parse(p['recordedAt']))
              ? new Date(p['recordedAt'])
              : item.createdAt && !Number.isNaN(Date.parse(item.createdAt))
                ? new Date(item.createdAt)
                : new Date();

          await db.insert(symptomCheckins).values({
            patientId,
            symptoms: JSON.stringify(symptomsArr),
            severity,
            notes,
            clientEventId,
            recordedAt,
          });
          symptomsSynced++;
          syncedIds.push(item.id);

          if (severity === 'severe' && assignedDoctor) {
            const [notif] = await db
              .insert(notifications)
              .values({
                userId: assignedDoctor.userId,
                title: `Severe Offline Symptom Synced: ${req.dbUser!.fullName}`,
                message: `Symptoms: ${symptomsArr.join(', ')}${notes ? ` — "${notes}"` : ''}`,
                category: 'alert',
                severity: 'warning',
              })
              .returning();
            emitToUser(assignedDoctor.userId, 'notification:new', notif);
          }
        } catch (err) {
          console.error(`Offline symptom sync failed for item ${item.id}:`, err);
        }
      } else if (item.kind === 'medication_ack') {
        try {
          const clientEventId =
            typeof p['clientEventId'] === 'string' && p['clientEventId'].trim()
              ? p['clientEventId'].trim()
              : item.id;
          const medId = Number(p['medicationId']);
          if (!Number.isInteger(medId) || medId <= 0) continue;

          const medRows = await db
            .select()
            .from(medications)
            .where(and(eq(medications.id, medId), eq(medications.patientId, patientId)))
            .limit(1);
          const med = medRows[0];
          if (!med) continue;

          const dup = await db
            .select({ id: medicationLogs.id })
            .from(medicationLogs)
            .where(
              and(
                eq(medicationLogs.patientId, patientId),
                eq(medicationLogs.clientEventId, clientEventId),
              ),
            )
            .limit(1);

          if (dup[0]) {
            deduplicatedCount++;
            syncedIds.push(item.id);
            continue;
          }

          const status =
            p['status'] === 'missed' || p['status'] === 'pending'
              ? p['status']
              : 'acknowledged_self_reported';
          const rawScheduledFor =
            typeof p['scheduledFor'] === 'string' ? p['scheduledFor'].trim() : '';
          const scheduledFor =
            rawScheduledFor &&
            SCHEDULED_FOR_REGEX.test(rawScheduledFor) &&
            isValidDateStr(rawScheduledFor.slice(0, 10))
              ? rawScheduledFor
              : `${getLocalDateStr()} ${getReminderTimes(med)[0]}`;

          const existingSlot = await db
            .select({ id: medicationLogs.id })
            .from(medicationLogs)
            .where(
              and(
                eq(medicationLogs.patientId, patientId),
                eq(medicationLogs.medicationId, medId),
                eq(medicationLogs.scheduledFor, scheduledFor),
              ),
            )
            .limit(1);

          if (existingSlot[0]) {
            await db
              .update(medicationLogs)
              .set({
                status,
                acknowledgedAt: status === 'acknowledged_self_reported' ? new Date() : null,
                notes: typeof p['notes'] === 'string' ? p['notes'].slice(0, 400) : null,
                clientEventId,
              })
              .where(eq(medicationLogs.id, existingSlot[0].id));
          } else {
            await db.insert(medicationLogs).values({
              medicationId: medId,
              patientId,
              status,
              scheduledFor,
              acknowledgedAt: status === 'acknowledged_self_reported' ? new Date() : null,
              notes: typeof p['notes'] === 'string' ? p['notes'].slice(0, 400) : null,
              clientEventId,
            });
          }
          medsSynced++;
          syncedIds.push(item.id);
        } catch (err) {
          console.error(`Offline medication sync failed for item ${item.id}:`, err);
        }
      }
    }

    if (syncedIds.length > 0) {
      await db.insert(activityLogs).values({
        actorUserId: req.dbUser!.id,
        actorRole: 'patient',
        action: 'offline_queue_synced',
        targetType: 'patient',
        targetId: String(patientId),
        details: `Synced ${syncedIds.length} queued items (${readingsSynced} readings, ${symptomsSynced} symptoms, ${medsSynced} meds, ${deduplicatedCount} deduplicated)`,
      });
      emitToPatient(patientId, 'reading:new', { patientId, syncedCount: syncedIds.length });
      if (medsSynced > 0) {
        emitToPatient(patientId, 'medication:updated', { patientId });
      }
      if (assignedDoctor) {
        emitToDoctor(assignedDoctor.doctorId, 'reading:new', {
          patientId,
          syncedCount: syncedIds.length,
        });
        if (medsSynced > 0) {
          emitToDoctor(assignedDoctor.doctorId, 'medication:updated', { patientId });
        }
      }
    }

    res.json({
      syncedIds,
      summary: {
        totalProcessed: syncedIds.length,
        readingsSynced,
        symptomsSynced,
        medsSynced,
        deduplicatedCount,
      },
    });
  } catch (error) {
    console.error('Offline queue sync failed:', error);
    res.status(500).json({ error: 'Unable to synchronize offline queue.' });
  }
});

// Direct / manual telemetry reading submission
router.post('/readings', async (req: AuthRequest, res) => {
  try {
    const patientId = req.dbUser!.patientId!;
    const schema = z.object({
      deviceId: z.number().int().positive().nullable().optional(),
      heartRate: z.coerce.number().int().min(25).max(230),
      spo2: z.coerce.number().min(60).max(100),
      bodyTemperature: z.coerce.number().min(32).max(43).default(36.7),
      skinTemperature: z.coerce.number().min(30).max(43).nullable().optional(),
      respiratoryRate: z.coerce.number().min(5).max(60).nullable().optional(),
      systolicBp: z.coerce.number().int().min(60).max(240).default(118),
      diastolicBp: z.coerce.number().int().min(35).max(150).default(76),
      steps: z.coerce.number().int().min(0).max(100000).default(0),
      activityLevel: z.enum(['resting', 'light', 'moderate', 'active']).default('resting'),
      sleepContext: z.enum(['awake_rest', 'sleep_rest', 'active']).optional(),
      sensorSource: z
        .enum(['simulated', 'esp32_ppg_imu', 'dataset_replay', 'manual_recheck'])
        .default('manual_recheck'),
      clientObservationId: z.string().trim().max(120).optional(),
      environmentalPm25: z.coerce.number().min(0).max(1000).nullable().optional(),
      environmentalMq9Ppm: z.coerce.number().min(0).max(1000).nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid reading input.' });
      return;
    }

    const result = await processAndStoreReading({
      patientId,
      deviceId: parsed.data.deviceId ?? null,
      heartRate: parsed.data.heartRate,
      spo2: parsed.data.spo2,
      bodyTemperature: parsed.data.bodyTemperature,
      skinTemperature: parsed.data.skinTemperature ?? null,
      respiratoryRate: parsed.data.respiratoryRate ?? null,
      systolicBp: parsed.data.systolicBp,
      diastolicBp: parsed.data.diastolicBp,
      steps: parsed.data.steps,
      activityLevel: parsed.data.activityLevel,
      sleepContext: parsed.data.sleepContext,
      sensorSource: parsed.data.sensorSource,
      clientObservationId: parsed.data.clientObservationId ?? null,
      environmentalPm25: parsed.data.environmentalPm25 ?? null,
      environmentalMq9Ppm: parsed.data.environmentalMq9Ppm ?? null,
      isSimulated: parsed.data.sensorSource === 'simulated',
    });

    res.status(201).json(result);
  } catch (error) {
    console.error('Patient manual reading submission failed:', error);
    res.status(500).json({ error: 'Unable to process reading.' });
  }
});

// Symptom check-ins
router.post('/symptoms', async (req: AuthRequest, res) => {
  try {
    const patientId = req.dbUser!.patientId!;
    const schema = z.object({
      symptoms: z.array(z.string().trim().min(1).max(80)).min(1).max(12),
      severity: z.enum(['mild', 'moderate', 'severe']).default('mild'),
      notes: z.string().trim().max(1000).optional(),
      clientEventId: z.string().trim().max(120).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid symptom check-in.' });
      return;
    }

    if (parsed.data.clientEventId) {
      const existing = await db
        .select()
        .from(symptomCheckins)
        .where(
          and(
            eq(symptomCheckins.patientId, patientId),
            eq(symptomCheckins.clientEventId, parsed.data.clientEventId),
          ),
        )
        .limit(1);
      if (existing[0]) {
        res.json({ symptom: existing[0], deduplicated: true });
        return;
      }
    }

    const [created] = await db
      .insert(symptomCheckins)
      .values({
        patientId,
        symptoms: JSON.stringify(parsed.data.symptoms),
        severity: parsed.data.severity,
        notes: parsed.data.notes || null,
        clientEventId: parsed.data.clientEventId || null,
      })
      .returning();

    const assignedDoctor = await getAssignedDoctor(patientId);
    if (assignedDoctor && parsed.data.severity !== 'mild') {
      const [notif] = await db
        .insert(notifications)
        .values({
          userId: assignedDoctor.userId,
          title: `Symptom Check-In (${parsed.data.severity.toUpperCase()}): ${req.dbUser!.fullName}`,
          message: `Reported: ${parsed.data.symptoms.join(', ')}${parsed.data.notes ? ` · "${parsed.data.notes}"` : ''}`,
          category: 'alert',
          severity: parsed.data.severity === 'severe' ? 'critical' : 'warning',
        })
        .returning();
      emitToUser(assignedDoctor.userId, 'notification:new', notif);
      emitToDoctor(assignedDoctor.doctorId, 'symptom:new', created);
    }

    await db.insert(activityLogs).values({
      actorUserId: req.dbUser!.id,
      actorRole: 'patient',
      action: 'symptom_checkin_logged',
      targetType: 'patient',
      targetId: String(patientId),
      details: `${parsed.data.severity} symptoms: ${parsed.data.symptoms.join(', ')}`,
    });

    res.status(201).json({ symptom: created });
  } catch (error) {
    console.error('Symptom check-in failed:', error);
    res.status(500).json({ error: 'Unable to record symptom check-in.' });
  }
});

const PATIENT_RX_READONLY_MESSAGE =
  'Medication prescriptions are managed by your assigned doctor. Patients have read-only access to prescriptions.';

// Patients have read-only access to prescriptions; only assigned doctors create/modify/discontinue them
router.post('/medications', (_req: AuthRequest, res) => {
  res.status(403).json({ error: PATIENT_RX_READONLY_MESSAGE });
});

router.patch('/medications/:medId', (_req: AuthRequest, res) => {
  res.status(403).json({ error: PATIENT_RX_READONLY_MESSAGE });
});

router.delete('/medications/:medId', (_req: AuthRequest, res) => {
  res.status(403).json({ error: PATIENT_RX_READONLY_MESSAGE });
});

// Self-reported Medication Acknowledgement (upserts per dose slot)
router.post('/medications/:medId/ack', async (req: AuthRequest, res) => {
  try {
    const patientId = req.dbUser!.patientId!;
    const medId = Number(req.params['medId']);
    if (!Number.isInteger(medId) || medId <= 0) {
      res.status(400).json({ error: 'Invalid medication id.' });
      return;
    }

    const medRows = await db
      .select()
      .from(medications)
      .where(and(eq(medications.id, medId), eq(medications.patientId, patientId)))
      .limit(1);
    const med = medRows[0];
    if (!med) {
      res.status(404).json({ error: 'Medication schedule not found.' });
      return;
    }

    const schema = z.object({
      status: z
        .enum(['acknowledged_self_reported', 'missed', 'pending'])
        .default('acknowledged_self_reported'),
      scheduledFor: z
        .string()
        .trim()
        .max(40)
        .regex(SCHEDULED_FOR_REGEX, 'Use YYYY-MM-DD or YYYY-MM-DD HH:MM format.')
        .optional(),
      notes: z.string().trim().max(500).optional(),
      clientEventId: z.string().trim().max(120).optional(),
    });
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid medication acknowledgement payload.',
      });
      return;
    }

    if (parsed.data.scheduledFor && !isValidDateStr(parsed.data.scheduledFor.slice(0, 10))) {
      res.status(400).json({ error: 'Invalid scheduled date.' });
      return;
    }

    if (parsed.data.clientEventId) {
      const existing = await db
        .select()
        .from(medicationLogs)
        .where(
          and(
            eq(medicationLogs.patientId, patientId),
            eq(medicationLogs.clientEventId, parsed.data.clientEventId),
          ),
        )
        .limit(1);
      if (existing[0]) {
        res.json({ log: existing[0], deduplicated: true });
        return;
      }
    }

    const defaultTime = getReminderTimes(med)[0] ?? med.reminderTime;
    const scheduledFor = parsed.data.scheduledFor
      ? parsed.data.scheduledFor.length === 10
        ? `${parsed.data.scheduledFor} ${defaultTime}`
        : parsed.data.scheduledFor
      : `${getLocalDateStr()} ${defaultTime}`;

    // Upsert by (patientId, medicationId, scheduledFor) to prevent duplicate conflicting dose logs
    const existingSlot = await db
      .select()
      .from(medicationLogs)
      .where(
        and(
          eq(medicationLogs.patientId, patientId),
          eq(medicationLogs.medicationId, medId),
          eq(medicationLogs.scheduledFor, scheduledFor),
        ),
      )
      .limit(1);

    let log: typeof medicationLogs.$inferSelect;
    let wasUpdated = false;

    if (existingSlot[0]) {
      const [updated] = await db
        .update(medicationLogs)
        .set({
          status: parsed.data.status,
          acknowledgedAt: parsed.data.status === 'acknowledged_self_reported' ? new Date() : null,
          notes: parsed.data.notes !== undefined ? parsed.data.notes || null : existingSlot[0].notes,
          clientEventId: parsed.data.clientEventId || existingSlot[0].clientEventId,
        })
        .where(eq(medicationLogs.id, existingSlot[0].id))
        .returning();
      log = updated;
      wasUpdated = true;
    } else {
      const [inserted] = await db
        .insert(medicationLogs)
        .values({
          medicationId: medId,
          patientId,
          status: parsed.data.status,
          scheduledFor,
          acknowledgedAt: parsed.data.status === 'acknowledged_self_reported' ? new Date() : null,
          notes: parsed.data.notes || null,
          clientEventId: parsed.data.clientEventId || null,
        })
        .returning();
      log = inserted;
    }

    emitToPatient(patientId, 'medication:updated', { patientId, medicationId: medId });
    const assignedDoctor = await getAssignedDoctor(patientId);
    if (assignedDoctor) {
      emitToDoctor(assignedDoctor.doctorId, 'medication:updated', {
        patientId,
        medicationId: medId,
      });
    }

    res.status(wasUpdated ? 200 : 201).json({ log, updated: wasUpdated });
  } catch (error) {
    console.error('Medication ack failed:', error);
    res.status(500).json({ error: 'Unable to log medication status.' });
  }
});

// Environmental exposure logging (contextual only, non-diagnostic)
router.post('/environment', async (req: AuthRequest, res) => {
  try {
    const patientId = req.dbUser!.patientId!;
    const schema = z.object({
      pm25: z.coerce.number().min(0).max(1000),
      pm10: z.coerce.number().min(0).max(1500),
      mq9Ppm: z.coerce.number().min(0).max(1000),
      sensorStatus: z
        .enum(['simulated_mq9_pm', 'hardware_mq9', 'disconnected'])
        .default('simulated_mq9_pm'),
      isSimulated: z.boolean().default(true),
      notes: z.string().trim().max(600).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid environmental reading.' });
      return;
    }

    const elevated = parsed.data.pm25 >= 55 || parsed.data.mq9Ppm >= 25;
    const correlatedVitalNote = elevated
      ? 'Elevated indoor air particulate/gas proxy logged for clinical context only (non-diagnostic).'
      : 'Ambient air quality within nominal demonstration range.';

    const [created] = await db
      .insert(environmentalExposures)
      .values({
        patientId,
        pm25: parsed.data.pm25,
        pm10: parsed.data.pm10,
        mq9Ppm: parsed.data.mq9Ppm,
        sensorStatus: parsed.data.sensorStatus,
        dataQuality: 'GOOD',
        isSimulated: parsed.data.isSimulated,
        correlatedVitalNote,
        notes: parsed.data.notes || null,
      })
      .returning();

    res.status(201).json({ exposure: created });
  } catch (error) {
    console.error('Environmental exposure log failed:', error);
    res.status(500).json({ error: 'Unable to log environmental exposure.' });
  }
});

// Complete a pending recheck request with a calm manual/wearable follow-up reading
router.post('/rechecks/:recheckId/complete', async (req: AuthRequest, res) => {
  try {
    const patientId = req.dbUser!.patientId!;
    const recheckId = Number(req.params['recheckId']);
    if (!Number.isInteger(recheckId) || recheckId <= 0) {
      res.status(400).json({ error: 'Invalid recheck request id.' });
      return;
    }

    const reqRows = await db
      .select()
      .from(recheckRequests)
      .where(and(eq(recheckRequests.id, recheckId), eq(recheckRequests.patientId, patientId)))
      .limit(1);

    const existingReq = reqRows[0];
    if (!existingReq) {
      res.status(404).json({ error: 'Recheck request not found.' });
      return;
    }

    const schema = z.object({
      heartRate: z.coerce.number().int().min(30).max(230),
      spo2: z.coerce.number().min(60).max(100),
      bodyTemperature: z.coerce.number().min(33).max(43).default(36.7),
      respiratoryRate: z.coerce.number().min(6).max(50).optional(),
      systolicBp: z.coerce.number().int().min(60).max(240).default(118),
      diastolicBp: z.coerce.number().int().min(35).max(150).default(76),
      patientNotes: z.string().trim().max(600).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid recheck reading.' });
      return;
    }

    const readingResult = await processAndStoreReading({
      patientId,
      heartRate: parsed.data.heartRate,
      spo2: parsed.data.spo2,
      bodyTemperature: parsed.data.bodyTemperature,
      respiratoryRate: parsed.data.respiratoryRate ?? null,
      systolicBp: parsed.data.systolicBp,
      diastolicBp: parsed.data.diastolicBp,
      steps: 0,
      activityLevel: 'resting',
      sleepContext: 'awake_rest',
      sensorSource: 'manual_recheck',
      isSimulated: false,
    });

    const [updatedRecheck] = await db
      .update(recheckRequests)
      .set({
        status: 'completed',
        responseReadingId: readingResult.reading.id,
        patientNotes: parsed.data.patientNotes || null,
        completedAt: new Date(),
      })
      .where(eq(recheckRequests.id, recheckId))
      .returning();

    const assignedDoctor = await getAssignedDoctor(patientId);
    if (assignedDoctor) {
      const [notif] = await db
        .insert(notifications)
        .values({
          userId: assignedDoctor.userId,
          title: `Recheck Completed: ${req.dbUser!.fullName}`,
          message: `Calm follow-up reading: HR ${parsed.data.heartRate} bpm · SpO2 ${parsed.data.spo2}%${parsed.data.patientNotes ? ` · "${parsed.data.patientNotes}"` : ''}`,
          category: 'recheck',
          severity: 'info',
        })
        .returning();
      emitToUser(assignedDoctor.userId, 'notification:new', notif);
      emitToDoctor(assignedDoctor.doctorId, 'recheck:completed', updatedRecheck);
    }

    res.json({ recheck: updatedRecheck, readingResult });
  } catch (error) {
    console.error('Complete recheck failed:', error);
    res.status(500).json({ error: 'Unable to complete recheck.' });
  }
});

// Patient SOS Urgent Help Trigger (portal button or simulated wearable SOS button)
router.post('/sos', async (req: AuthRequest, res) => {
  try {
    const patientId = req.dbUser!.patientId!;
    const schema = z.object({
      triggerSource: z.enum(['portal_button', 'wearable_sos_sim']).default('portal_button'),
      notes: z.string().trim().max(500).optional(),
      deviceId: z.number().int().positive().optional(),
    });
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid SOS trigger payload.' });
      return;
    }

    const now = new Date();
    const [sos] = await db
      .insert(sosEvents)
      .values({
        patientId,
        triggerSource: parsed.data.triggerSource,
        status: 'active',
        notes: parsed.data.notes || 'Urgent SOS assistance requested by patient.',
        hapticAckSent: true,
      })
      .returning();

    // Update patient's wearable haptic & SOS timestamp if available
    const devRows = parsed.data.deviceId
      ? await db
          .select({ id: wearableDevices.id })
          .from(wearableDevices)
          .where(and(eq(wearableDevices.id, parsed.data.deviceId), eq(wearableDevices.patientId, patientId)))
          .limit(1)
      : await db
          .select({ id: wearableDevices.id })
          .from(wearableDevices)
          .where(eq(wearableDevices.patientId, patientId))
          .limit(1);

    if (devRows[0]) {
      await db
        .update(wearableDevices)
        .set({ lastSosAt: now, lastHapticAt: now })
        .where(eq(wearableDevices.id, devRows[0].id));
    }

    await db
      .update(patients)
      .set({ healthStatus: 'critical' })
      .where(eq(patients.id, patientId));

    const [patientNotif] = await db
      .insert(notifications)
      .values({
        userId: req.dbUser!.id,
        title: 'SOS Urgent Help Dispatched',
        message: 'Your SOS signal was logged and routed to your assigned clinician and care administrators. Haptic confirmation acknowledged.',
        category: 'sos',
        severity: 'critical',
      })
      .returning();
    emitToUser(req.dbUser!.id, 'notification:new', patientNotif);

    const assignedDoctor = await getAssignedDoctor(patientId);
    const sosPayload = { ...sos, patientName: req.dbUser!.fullName };

    if (assignedDoctor) {
      const [docNotif] = await db
        .insert(notifications)
        .values({
          userId: assignedDoctor.userId,
          title: `URGENT SOS: ${req.dbUser!.fullName}`,
          message: `Triggered via ${parsed.data.triggerSource.replace(/_/g, ' ')}. ${parsed.data.notes || 'Immediate clinician review requested.'}`,
          category: 'sos',
          severity: 'critical',
        })
        .returning();
      emitToUser(assignedDoctor.userId, 'notification:new', docNotif);
      emitToDoctor(assignedDoctor.doctorId, 'sos:new', sosPayload);
    }

    const adminUsers = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.role, 'admin'), eq(users.status, 'active')));

    for (const adm of adminUsers) {
      const [admNotif] = await db
        .insert(notifications)
        .values({
          userId: adm.id,
          title: `SOS Alert: ${req.dbUser!.fullName}`,
          message: `Patient #${patientId} triggered SOS (${parsed.data.triggerSource}).`,
          category: 'sos',
          severity: 'critical',
        })
        .returning();
      emitToUser(adm.id, 'notification:new', admNotif);
    }

    emitToPatient(patientId, 'sos:new', sosPayload);
    emitToAdmins('sos:new', sosPayload);

    await db.insert(activityLogs).values({
      actorUserId: req.dbUser!.id,
      actorRole: 'patient',
      action: 'sos_triggered',
      targetType: 'sos_event',
      targetId: String(sos.id),
      details: `SOS triggered via ${parsed.data.triggerSource} (haptic ack sent)`,
    });

    res.status(201).json({ sos });
  } catch (error) {
    console.error('Patient SOS trigger failed:', error);
    res.status(500).json({ error: 'Unable to dispatch SOS event.' });
  }
});

router.patch('/profile', async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      fullName: z.string().trim().min(2).max(120),
      phoneNumber: z.string().trim().min(6).max(30),
      age: z.coerce.number().int().min(1).max(120),
      gender: z.string().trim().min(1).max(40),
      emergencyContact: z.string().trim().min(4).max(120),
      medicalHistory: z.string().trim().max(2000).optional().default(''),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile data.' });
      return;
    }

    const patientId = req.dbUser!.patientId!;
    await db
      .update(users)
      .set({
        fullName: parsed.data.fullName,
        phoneNumber: parsed.data.phoneNumber,
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.dbUser!.id));

    const [updatedPatient] = await db
      .update(patients)
      .set({
        age: parsed.data.age,
        gender: parsed.data.gender,
        emergencyContact: parsed.data.emergencyContact,
        medicalHistory: parsed.data.medicalHistory || null,
      })
      .where(eq(patients.id, patientId))
      .returning();

    await db.insert(activityLogs).values({
      actorUserId: req.dbUser!.id,
      actorRole: 'patient',
      action: 'patient_profile_updated',
      targetType: 'patient',
      targetId: String(patientId),
      details: 'Updated personal & emergency contact profile',
    });

    res.json({ patient: updatedPatient, fullName: parsed.data.fullName });
  } catch (error) {
    console.error('Patient profile update failed:', error);
    res.status(500).json({ error: 'Unable to update patient profile.' });
  }
});

router.post('/devices', async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      deviceIdentifier: z.string().trim().min(3).max(80),
      deviceName: z.string().trim().min(2).max(100),
      hardwareType: z.enum(['simulated', 'esp32_max30102', 'esp32_ppg_imu_lora', 'smartwatch_api']),
      loraNodeId: z.string().trim().max(60).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid device details.' });
      return;
    }

    const existing = await db
      .select({ id: wearableDevices.id })
      .from(wearableDevices)
      .where(eq(wearableDevices.deviceIdentifier, parsed.data.deviceIdentifier))
      .limit(1);

    if (existing[0]) {
      res.status(409).json({ error: 'A device with this identifier is already registered.' });
      return;
    }

    const isSim = parsed.data.hardwareType === 'simulated';
    const rawApiKey = !isSim ? `pc_dev_${crypto.randomBytes(16).toString('hex')}` : null;

    const [device] = await db
      .insert(wearableDevices)
      .values({
        deviceIdentifier: parsed.data.deviceIdentifier,
        deviceName: parsed.data.deviceName,
        hardwareType: parsed.data.hardwareType,
        patientId: req.dbUser!.patientId!,
        connectionStatus: 'disconnected',
        operatingMode: isSim ? 'simulation' : 'hardware',
        isSimulated: isSim,
        batteryLevel: 100,
        firmwareVersion:
          parsed.data.hardwareType === 'esp32_ppg_imu_lora'
            ? 'esp32-lora-2.2'
            : parsed.data.hardwareType === 'esp32_max30102'
              ? 'esp32-1.0'
              : '2.2.0-vg',
        hasPpg: true,
        hasImu: parsed.data.hardwareType !== 'esp32_max30102',
        hasHaptic: true,
        hasSosButton: true,
        loraNodeId: parsed.data.loraNodeId || null,
        apiKeyHash: rawApiKey ? hashSecretToken(rawApiKey) : null,
      })
      .returning();

    res.status(201).json({
      device: {
        id: device.id,
        deviceIdentifier: device.deviceIdentifier,
        deviceName: device.deviceName,
        hardwareType: device.hardwareType,
        connectionStatus: device.connectionStatus,
        operatingMode: device.operatingMode,
        isSimulated: device.isSimulated,
        batteryLevel: device.batteryLevel,
        firmwareVersion: device.firmwareVersion,
        hasPpg: device.hasPpg,
        hasImu: device.hasImu,
        hasHaptic: device.hasHaptic,
        hasSosButton: device.hasSosButton,
        loraNodeId: device.loraNodeId,
      },
      provisionedIngestKey: rawApiKey,
    });
  } catch (error) {
    console.error('Device registration failed:', error);
    res.status(500).json({ error: 'Unable to register wearable device.' });
  }
});

router.patch('/devices/:deviceId/mode', async (req: AuthRequest, res) => {
  try {
    const deviceId = Number(req.params['deviceId']);
    const patientId = req.dbUser!.patientId!;
    const schema = z.object({
      operatingMode: z.enum(['simulation', 'hardware', 'disconnected']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid operatingMode.' });
      return;
    }

    const rows = await db
      .select()
      .from(wearableDevices)
      .where(and(eq(wearableDevices.id, deviceId), eq(wearableDevices.patientId, patientId)))
      .limit(1);
    if (!rows[0]) {
      res.status(404).json({ error: 'Device not found.' });
      return;
    }

    if (parsed.data.operatingMode !== 'simulation') {
      await stopSimulation(patientId, req.dbUser!.id);
    }

    const nextConnection =
      parsed.data.operatingMode === 'disconnected'
        ? 'disconnected'
        : parsed.data.operatingMode === 'hardware'
          ? 'connected'
          : 'simulating';

    const [updated] = await db
      .update(wearableDevices)
      .set({
        operatingMode: parsed.data.operatingMode,
        connectionStatus: nextConnection,
        isSimulated: parsed.data.operatingMode === 'simulation',
      })
      .where(eq(wearableDevices.id, deviceId))
      .returning();

    emitToPatient(patientId, 'device:status', {
      deviceId,
      patientId,
      operatingMode: updated.operatingMode,
      connectionStatus: updated.connectionStatus,
    });

    res.json({ device: updated });
  } catch (error) {
    console.error('Device mode switch failed:', error);
    res.status(500).json({ error: 'Unable to switch device operating mode.' });
  }
});

router.post('/devices/:deviceId/disconnect', async (req: AuthRequest, res) => {
  try {
    const deviceId = Number(req.params['deviceId']);
    const patientId = req.dbUser!.patientId!;
    const rows = await db
      .select()
      .from(wearableDevices)
      .where(and(eq(wearableDevices.id, deviceId), eq(wearableDevices.patientId, patientId)))
      .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: 'Device not found.' });
      return;
    }

    await stopSimulation(patientId, req.dbUser!.id);
    await db
      .update(wearableDevices)
      .set({ connectionStatus: 'disconnected', operatingMode: 'disconnected' })
      .where(eq(wearableDevices.id, deviceId));

    const [notif] = await db
      .insert(notifications)
      .values({
        userId: req.dbUser!.id,
        title: 'Wearable Device Disconnected',
        message: `${rows[0].deviceName} (${rows[0].deviceIdentifier}) was disconnected.`,
        category: 'device',
        severity: 'warning',
      })
      .returning();
    emitToUser(req.dbUser!.id, 'notification:new', notif);

    res.json({ status: 'disconnected' });
  } catch (error) {
    console.error('Device disconnect failed:', error);
    res.status(500).json({ error: 'Unable to disconnect device.' });
  }
});

router.post('/simulator/start', async (req: AuthRequest, res) => {
  try {
    const patientId = req.dbUser!.patientId!;
    const schema = z.object({
      deviceId: z.coerce.number().int().positive().optional(),
      scenario: z.enum(simulationScenarios).default('circadian'),
    });
    const parsed = schema.safeParse(req.body ?? {});
    const requestedDeviceId = parsed.success ? parsed.data.deviceId : undefined;
    const scenario: SimulationScenario = parsed.success ? parsed.data.scenario : 'circadian';

    let deviceRows = requestedDeviceId
      ? await db
          .select()
          .from(wearableDevices)
          .where(and(eq(wearableDevices.id, requestedDeviceId), eq(wearableDevices.patientId, patientId)))
          .limit(1)
      : await db
          .select()
          .from(wearableDevices)
          .where(eq(wearableDevices.patientId, patientId))
          .limit(1);

    let device = deviceRows[0];
    if (!device) {
      const [created] = await db
        .insert(wearableDevices)
        .values({
          deviceIdentifier: `PC-BAND-${String(patientId).padStart(4, '0')}`,
          deviceName: 'VitaGuard Demo Band',
          hardwareType: 'simulated',
          patientId,
          connectionStatus: 'simulating',
          operatingMode: 'simulation',
          isSimulated: true,
        })
        .returning();
      device = created;
    }

    const sim = await startSimulation(patientId, device.id, req.dbUser!.id, scenario);
    res.json(sim);
  } catch (error) {
    console.error('Failed to start simulation:', error);
    res.status(500).json({ error: 'Unable to start wearable simulator.' });
  }
});

router.post('/simulator/stop', async (req: AuthRequest, res) => {
  try {
    const sim = await stopSimulation(req.dbUser!.patientId!, req.dbUser!.id);
    res.json(sim);
  } catch (error) {
    console.error('Failed to stop simulation:', error);
    res.status(500).json({ error: 'Unable to stop wearable simulator.' });
  }
});

router.post('/simulator/anomaly', async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      severity: z.enum(['warning', 'critical']).optional(),
      scenario: z.enum(simulationScenarios).optional(),
    });
    const parsed = schema.safeParse(req.body ?? {});
    const mode: 'warning' | 'critical' | SimulationScenario =
      parsed.success && parsed.data.scenario
        ? parsed.data.scenario
        : parsed.success && parsed.data.severity === 'critical'
          ? 'critical'
          : 'warning';

    const patientId = req.dbUser!.patientId!;
    const devices = await db
      .select()
      .from(wearableDevices)
      .where(eq(wearableDevices.patientId, patientId))
      .limit(1);

    let device = devices[0];
    if (!device) {
      const [created] = await db
        .insert(wearableDevices)
        .values({
          deviceIdentifier: `PC-BAND-${String(patientId).padStart(4, '0')}`,
          deviceName: 'VitaGuard Demo Band',
          hardwareType: 'simulated',
          patientId,
          connectionStatus: 'simulating',
          operatingMode: 'simulation',
          isSimulated: true,
        })
        .returning();
      device = created;
    }

    const result = await generateSimulatedTick(patientId, device.id, mode);
    res.json(result);
  } catch (error) {
    console.error('Simulated anomaly failed:', error);
    res.status(500).json({ error: 'Unable to simulate abnormal reading.' });
  }
});

router.patch('/notifications/:id/read', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, req.dbUser!.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('Mark notification read failed:', error);
    res.status(500).json({ error: 'Unable to update notification.' });
  }
});

router.patch('/notifications/read-all', async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.dbUser!.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Mark all notifications read failed:', error);
    res.status(500).json({ error: 'Unable to mark notifications read.' });
  }
});

export default router;
