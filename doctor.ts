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
  patientBaselines,
  patients,
  recheckRequests,
  sosEvents,
  symptomCheckins,
  users,
  wearableDevices,
} from '../db/schema.ts';
import {
  FREQUENCY_VALUES,
  PRESCRIPTION_STATUS_VALUES,
  TIME_REGEX,
  formatDisplayTime,
  getDefaultScheduleLabel,
  getReminderTimes,
  normalizeFrequency,
  normalizePrescriptionStatus,
  normalizeReminderTimes,
  resolveScheduleWindow,
  type PrescriptionStatus,
} from '../lib/medicationUtils.ts';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth.ts';
import { ensureDefaultThresholds } from '../services/alertEngine.ts';
import {
  createBaselineCheckpoint,
  getPatientBaselineState,
  reopenBaselineAfterReview,
  rollbackBaselineToCheckpoint,
} from '../services/baselineEngine.ts';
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
router.use(requireAuth, requireRole('doctor'));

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

async function assertDoctorAssignment(doctorId: number, patientId: number): Promise<boolean> {
  const rows = await db
    .select({ id: doctorPatientAssignments.id })
    .from(doctorPatientAssignments)
    .where(
      and(
        eq(doctorPatientAssignments.doctorId, doctorId),
        eq(doctorPatientAssignments.patientId, patientId),
        eq(doctorPatientAssignments.isActive, true),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

router.get('/dashboard', async (req: AuthRequest, res) => {
  try {
    const doctorId = req.dbUser!.doctorId!;

    const [doctorRows, assignments, notifList, thresholds] = await Promise.all([
      db
        .select({
          id: doctors.id,
          fullName: users.fullName,
          email: users.email,
          phoneNumber: users.phoneNumber,
          specialization: doctors.specialization,
          medicalRegNumber: doctors.medicalRegNumber,
          hospitalClinic: doctors.hospitalClinic,
          approvalStatus: doctors.approvalStatus,
        })
        .from(doctors)
        .innerJoin(users, eq(doctors.userId, users.id))
        .where(eq(doctors.id, doctorId))
        .limit(1),
      db
        .select({
          patientId: patients.id,
          userId: patients.userId,
          fullName: users.fullName,
          email: users.email,
          phoneNumber: users.phoneNumber,
          age: patients.age,
          gender: patients.gender,
          emergencyContact: patients.emergencyContact,
          medicalHistory: patients.medicalHistory,
          healthStatus: patients.healthStatus,
          assignedAt: doctorPatientAssignments.assignedAt,
        })
        .from(doctorPatientAssignments)
        .innerJoin(patients, eq(doctorPatientAssignments.patientId, patients.id))
        .innerJoin(users, eq(patients.userId, users.id))
        .where(
          and(
            eq(doctorPatientAssignments.doctorId, doctorId),
            eq(doctorPatientAssignments.isActive, true),
          ),
        ),
      db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, req.dbUser!.id))
        .orderBy(desc(notifications.createdAt))
        .limit(40),
      ensureDefaultThresholds(),
    ]);

    const patientIds = assignments.map((a) => a.patientId);

    const [devices, alerts, baselinesAll, pendingRechecks, activeSosEvents] =
      patientIds.length > 0
        ? await Promise.all([
            db
              .select({
                id: wearableDevices.id,
                deviceIdentifier: wearableDevices.deviceIdentifier,
                deviceName: wearableDevices.deviceName,
                hardwareType: wearableDevices.hardwareType,
                patientId: wearableDevices.patientId,
                connectionStatus: wearableDevices.connectionStatus,
                operatingMode: wearableDevices.operatingMode,
                isSimulated: wearableDevices.isSimulated,
                batteryLevel: wearableDevices.batteryLevel,
                hasPpg: wearableDevices.hasPpg,
                hasImu: wearableDevices.hasImu,
                hasHaptic: wearableDevices.hasHaptic,
                hasSosButton: wearableDevices.hasSosButton,
                loraNodeId: wearableDevices.loraNodeId,
                lastSyncAt: wearableDevices.lastSyncAt,
              })
              .from(wearableDevices)
              .where(inArray(wearableDevices.patientId, patientIds)),
            db
              .select({
                id: healthAlerts.id,
                patientId: healthAlerts.patientId,
                patientName: users.fullName,
                parameterName: healthAlerts.parameterName,
                recordedValue: healthAlerts.recordedValue,
                thresholdNote: healthAlerts.thresholdNote,
                severity: healthAlerts.severity,
                alertCategory: healthAlerts.alertCategory,
                status: healthAlerts.status,
                acknowledgementStatus: healthAlerts.acknowledgementStatus,
                trustedBaselineSnapshot: healthAlerts.trustedBaselineSnapshot,
                adaptiveBaselineSnapshot: healthAlerts.adaptiveBaselineSnapshot,
                trendSummary: healthAlerts.trendSummary,
                contextSnapshot: healthAlerts.contextSnapshot,
                dataQuality: healthAlerts.dataQuality,
                evidenceJson: healthAlerts.evidenceJson,
                suggestedAction: healthAlerts.suggestedAction,
                doctorRemarks: healthAlerts.doctorRemarks,
                reviewedAt: healthAlerts.reviewedAt,
                isSimulated: healthAlerts.isSimulated,
                createdAt: healthAlerts.createdAt,
              })
              .from(healthAlerts)
              .innerJoin(patients, eq(healthAlerts.patientId, patients.id))
              .innerJoin(users, eq(patients.userId, users.id))
              .where(inArray(healthAlerts.patientId, patientIds))
              .orderBy(desc(healthAlerts.createdAt))
              .limit(100),
            db
              .select()
              .from(patientBaselines)
              .where(inArray(patientBaselines.patientId, patientIds)),
            db
              .select({
                id: recheckRequests.id,
                patientId: recheckRequests.patientId,
                patientName: users.fullName,
                requestedReason: recheckRequests.requestedReason,
                status: recheckRequests.status,
                createdAt: recheckRequests.createdAt,
              })
              .from(recheckRequests)
              .innerJoin(patients, eq(recheckRequests.patientId, patients.id))
              .innerJoin(users, eq(patients.userId, users.id))
              .where(
                and(
                  inArray(recheckRequests.patientId, patientIds),
                  eq(recheckRequests.status, 'pending'),
                ),
              )
              .orderBy(desc(recheckRequests.createdAt)),
            db
              .select({
                id: sosEvents.id,
                patientId: sosEvents.patientId,
                patientName: users.fullName,
                triggerSource: sosEvents.triggerSource,
                status: sosEvents.status,
                notes: sosEvents.notes,
                hapticAckSent: sosEvents.hapticAckSent,
                createdAt: sosEvents.createdAt,
              })
              .from(sosEvents)
              .innerJoin(patients, eq(sosEvents.patientId, patients.id))
              .innerJoin(users, eq(patients.userId, users.id))
              .where(inArray(sosEvents.patientId, patientIds))
              .orderBy(desc(sosEvents.createdAt))
              .limit(20),
          ])
        : [[], [], [], [], []];

    const enrichedPatients = await Promise.all(
      assignments.map(async (p) => {
        const latestRows = await db
          .select()
          .from(healthReadings)
          .where(eq(healthReadings.patientId, p.patientId))
          .orderBy(desc(healthReadings.recordedAt))
          .limit(1);
        const patientDevices = devices.filter((d) => d.patientId === p.patientId);
        const pBaselines = baselinesAll.filter((b) => b.patientId === p.patientId);
        const anyFrozen = pBaselines.some((b) => b.isFrozen);
        const pendingRecheckCount = pendingRechecks.filter((r) => r.patientId === p.patientId).length;
        const activeSos = activeSosEvents.some((s) => s.patientId === p.patientId && s.status === 'active');

        return {
          ...p,
          latestReading: latestRows[0] ?? null,
          devices: patientDevices,
          baselineFrozen: anyFrozen,
          pendingRecheckCount,
          activeSos,
          simulation: getSimulationStatus(p.patientId),
        };
      }),
    );

    const stats = {
      totalAssigned: enrichedPatients.length,
      stable: enrichedPatients.filter((p) => p.healthStatus === 'normal').length,
      attention: enrichedPatients.filter((p) => p.healthStatus === 'attention').length,
      critical: enrichedPatients.filter((p) => p.healthStatus === 'critical').length,
      openCriticalAlerts: alerts.filter((a) => a.status === 'open' && a.severity === 'critical').length,
      connectedDevices: devices.filter((d) => d.connectionStatus !== 'disconnected').length,
      frozenBaselines: enrichedPatients.filter((p) => p.baselineFrozen).length,
      activeSosCount: activeSosEvents.filter((s) => s.status === 'active').length,
    };

    res.json({
      doctor: doctorRows[0] ?? null,
      stats,
      patients: enrichedPatients,
      alerts,
      pendingRechecks,
      sosEvents: activeSosEvents,
      notifications: notifList,
      thresholds,
    });
  } catch (error) {
    console.error('Doctor dashboard load failed:', error);
    res.status(500).json({ error: 'Unable to load doctor dashboard.' });
  }
});

router.get('/patients/:patientId', async (req: AuthRequest, res) => {
  try {
    const doctorId = req.dbUser!.doctorId!;
    const patientId = Number(req.params['patientId']);
    if (!Number.isInteger(patientId) || patientId <= 0) {
      res.status(400).json({ error: 'Invalid patient id.' });
      return;
    }

    if (!(await assertDoctorAssignment(doctorId, patientId))) {
      res.status(403).json({ error: 'Forbidden: Patient is not assigned to your care list.' });
      return;
    }

    const range = typeof req.query['range'] === 'string' ? req.query['range'] : '7d';
    const fromStr = typeof req.query['from'] === 'string' ? req.query['from'] : undefined;
    const toStr = typeof req.query['to'] === 'string' ? req.query['to'] : undefined;

    const now = new Date();
    let start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    let end = now;
    if (range === 'today') {
      start = new Date(now);
      start.setHours(0, 0, 0, 0);
    } else if (range === '30d') {
      start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    } else if (range === 'custom' && fromStr) {
      const f = new Date(fromStr);
      if (!Number.isNaN(f.getTime())) start = f;
      if (toStr) {
        const t = new Date(toStr);
        if (!Number.isNaN(t.getTime())) {
          t.setHours(23, 59, 59, 999);
          end = t;
        }
      }
    }

    const [
      patientRows,
      readings,
      alerts,
      notes,
      devices,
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
          patientId: patients.id,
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
        .limit(300),
      db
        .select()
        .from(healthAlerts)
        .where(eq(healthAlerts.patientId, patientId))
        .orderBy(desc(healthAlerts.createdAt))
        .limit(50),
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
        .limit(30),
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
          hasPpg: wearableDevices.hasPpg,
          hasImu: wearableDevices.hasImu,
          hasHaptic: wearableDevices.hasHaptic,
          hasSosButton: wearableDevices.hasSosButton,
          loraNodeId: wearableDevices.loraNodeId,
          lastSyncAt: wearableDevices.lastSyncAt,
        })
        .from(wearableDevices)
        .where(eq(wearableDevices.patientId, patientId)),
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
        .limit(200),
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

    const doctorNameMap = await getDoctorNameMap(meds.map((m) => m.doctorId));
    const enrichedMeds = meds.map((m) => ({
      ...m,
      doctorName: m.doctorId ? (doctorNameMap.get(m.doctorId) ?? null) : null,
    }));

    res.json({
      patient: patientRows[0] ?? null,
      readings: readings.slice().reverse(),
      recentReadings: readings.slice(0, 40),
      alerts,
      notes,
      devices,
      baselines: baselineState.baselines,
      baselineEvents: baselineState.events,
      symptoms,
      medications: enrichedMeds,
      medicationLogs: medLogs,
      environmentalExposures: envExposures,
      recheckRequests: rechecks,
      sosEvents: sosList,
      simulation: getSimulationStatus(patientId),
    });
  } catch (error) {
    console.error('Doctor patient detail load failed:', error);
    res.status(500).json({ error: 'Unable to load patient clinical record.' });
  }
});

router.patch('/alerts/:alertId', async (req: AuthRequest, res) => {
  try {
    const doctorId = req.dbUser!.doctorId!;
    const alertId = Number(req.params['alertId']);

    const schema = z.object({
      status: z.enum(['open', 'reviewed', 'resolved']),
      acknowledgementStatus: z
        .enum(['unacknowledged', 'acknowledged', 'under_review', 'recheck_requested', 'resolved'])
        .optional(),
      doctorRemarks: z.string().trim().max(1000).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid alert update payload.' });
      return;
    }

    const alertRows = await db
      .select()
      .from(healthAlerts)
      .where(eq(healthAlerts.id, alertId))
      .limit(1);
    const alert = alertRows[0];
    if (!alert) {
      res.status(404).json({ error: 'Alert not found.' });
      return;
    }

    if (!(await assertDoctorAssignment(doctorId, alert.patientId))) {
      res.status(403).json({ error: 'Forbidden: Patient is not assigned to you.' });
      return;
    }

    const nextAckStatus =
      parsed.data.acknowledgementStatus ??
      (parsed.data.status === 'resolved'
        ? 'resolved'
        : parsed.data.status === 'reviewed'
          ? 'acknowledged'
          : alert.acknowledgementStatus);

    const [updated] = await db
      .update(healthAlerts)
      .set({
        status: parsed.data.status,
        acknowledgementStatus: nextAckStatus,
        acknowledgedBy: req.dbUser!.id,
        acknowledgedAt: new Date(),
        doctorRemarks: parsed.data.doctorRemarks ?? alert.doctorRemarks,
        reviewedAt: new Date(),
        doctorId,
      })
      .where(eq(healthAlerts.id, alertId))
      .returning();

    if (parsed.data.status === 'resolved') {
      const remainingOpen = await db
        .select({ severity: healthAlerts.severity })
        .from(healthAlerts)
        .where(and(eq(healthAlerts.patientId, alert.patientId), eq(healthAlerts.status, 'open')));

      const nextStatus = remainingOpen.some((a) => a.severity === 'critical')
        ? 'critical'
        : remainingOpen.length > 0
          ? 'attention'
          : 'normal';

      await db
        .update(patients)
        .set({ healthStatus: nextStatus })
        .where(eq(patients.id, alert.patientId));
    }

    const patientUserRows = await db
      .select({ userId: patients.userId })
      .from(patients)
      .where(eq(patients.id, alert.patientId))
      .limit(1);

    if (patientUserRows[0]) {
      const [notif] = await db
        .insert(notifications)
        .values({
          userId: patientUserRows[0].userId,
          title: `Clinician Update on ${alert.parameterName}`,
          message: `Dr. ${req.dbUser!.fullName} marked your alert as ${parsed.data.status} (${nextAckStatus})${parsed.data.doctorRemarks ? `: "${parsed.data.doctorRemarks}"` : '.'}`,
          category: 'doctor_update',
          severity: 'info',
          relatedAlertId: alert.id,
        })
        .returning();
      emitToUser(patientUserRows[0].userId, 'notification:new', notif);
    }

    emitToPatient(alert.patientId, 'alert:updated', updated);

    await db.insert(activityLogs).values({
      actorUserId: req.dbUser!.id,
      actorRole: 'doctor',
      action: 'alert_status_updated',
      targetType: 'health_alert',
      targetId: String(alertId),
      details: `Marked alert ${alertId} as ${parsed.data.status} (${nextAckStatus})`,
    });

    res.json({ alert: updated });
  } catch (error) {
    console.error('Update alert failed:', error);
    res.status(500).json({ error: 'Unable to update alert status.' });
  }
});

// Protected Baseline Governance: Checkpoint
router.post('/patients/:patientId/baseline/checkpoint', async (req: AuthRequest, res) => {
  try {
    const doctorId = req.dbUser!.doctorId!;
    const patientId = Number(req.params['patientId']);
    if (!(await assertDoctorAssignment(doctorId, patientId))) {
      res.status(403).json({ error: 'Forbidden: Patient is not assigned to you.' });
      return;
    }
    const schema = z.object({
      anchorType: z.enum(['awake_rest', 'sleep_rest']).default('awake_rest'),
      reason: z.string().trim().min(2).max(500).default('Clinician verified resting checkpoint'),
    });
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid baseline checkpoint payload.' });
      return;
    }

    await createBaselineCheckpoint(
      patientId,
      parsed.data.anchorType,
      req.dbUser!.id,
      parsed.data.reason,
    );
    const state = await getPatientBaselineState(patientId);
    emitToPatient(patientId, 'baseline:updated', { patientId, action: 'checkpoint' });
    res.json(state);
  } catch (error) {
    console.error('Baseline checkpoint failed:', error);
    res.status(500).json({ error: 'Unable to create baseline checkpoint.' });
  }
});

// Protected Baseline Governance: Rollback to Checkpoint
router.post('/patients/:patientId/baseline/rollback', async (req: AuthRequest, res) => {
  try {
    const doctorId = req.dbUser!.doctorId!;
    const patientId = Number(req.params['patientId']);
    if (!(await assertDoctorAssignment(doctorId, patientId))) {
      res.status(403).json({ error: 'Forbidden: Patient is not assigned to you.' });
      return;
    }
    const schema = z.object({
      anchorType: z.enum(['awake_rest', 'sleep_rest']).default('awake_rest'),
      reason: z.string().trim().min(2).max(500).default('Clinician rolled back baseline to verified checkpoint'),
    });
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid rollback payload.' });
      return;
    }

    await rollbackBaselineToCheckpoint(
      patientId,
      parsed.data.anchorType,
      req.dbUser!.id,
      parsed.data.reason,
    );
    const state = await getPatientBaselineState(patientId);
    emitToPatient(patientId, 'baseline:updated', { patientId, action: 'rollback' });
    res.json(state);
  } catch (error) {
    console.error('Baseline rollback failed:', error);
    res.status(500).json({ error: 'Unable to rollback baseline.' });
  }
});

// Protected Baseline Governance: Reopen After Review
router.post('/patients/:patientId/baseline/reopen', async (req: AuthRequest, res) => {
  try {
    const doctorId = req.dbUser!.doctorId!;
    const patientId = Number(req.params['patientId']);
    if (!(await assertDoctorAssignment(doctorId, patientId))) {
      res.status(403).json({ error: 'Forbidden: Patient is not assigned to you.' });
      return;
    }
    const schema = z.object({
      anchorType: z.enum(['awake_rest', 'sleep_rest']).default('awake_rest'),
      reason: z.string().trim().min(2).max(500).default('Clinician reopened baseline adaptation after clinical review'),
      adoptAdaptiveAsTrusted: z.boolean().default(false),
    });
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reopen payload.' });
      return;
    }

    await reopenBaselineAfterReview(
      patientId,
      parsed.data.anchorType,
      req.dbUser!.id,
      parsed.data.reason,
      parsed.data.adoptAdaptiveAsTrusted,
    );
    const state = await getPatientBaselineState(patientId);
    emitToPatient(patientId, 'baseline:updated', { patientId, action: 'reopen' });
    res.json(state);
  } catch (error) {
    console.error('Baseline reopen failed:', error);
    res.status(500).json({ error: 'Unable to reopen baseline.' });
  }
});

// Request calm recheck from patient
router.post('/patients/:patientId/recheck', async (req: AuthRequest, res) => {
  try {
    const doctorId = req.dbUser!.doctorId!;
    const patientId = Number(req.params['patientId']);
    if (!(await assertDoctorAssignment(doctorId, patientId))) {
      res.status(403).json({ error: 'Forbidden: Patient is not assigned to you.' });
      return;
    }

    const schema = z.object({
      requestedReason: z.string().trim().min(3).max(600),
      alertId: z.number().int().positive().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Recheck reason is required.' });
      return;
    }

    const [recheck] = await db
      .insert(recheckRequests)
      .values({
        alertId: parsed.data.alertId ?? null,
        patientId,
        doctorId,
        requestedReason: parsed.data.requestedReason,
        status: 'pending',
      })
      .returning();

    if (parsed.data.alertId) {
      await db
        .update(healthAlerts)
        .set({ acknowledgementStatus: 'recheck_requested', doctorId })
        .where(eq(healthAlerts.id, parsed.data.alertId));
    }

    const patientUserRows = await db
      .select({ userId: patients.userId })
      .from(patients)
      .where(eq(patients.id, patientId))
      .limit(1);

    if (patientUserRows[0]) {
      const [notif] = await db
        .insert(notifications)
        .values({
          userId: patientUserRows[0].userId,
          title: `Recheck Requested by ${req.dbUser!.fullName}`,
          message: parsed.data.requestedReason,
          category: 'recheck',
          severity: 'warning',
        })
        .returning();
      emitToUser(patientUserRows[0].userId, 'notification:new', notif);
    }
    emitToPatient(patientId, 'recheck:new', recheck);

    res.status(201).json({ recheck });
  } catch (error) {
    console.error('Request recheck failed:', error);
    res.status(500).json({ error: 'Unable to create recheck request.' });
  }
});

const doctorFrequencyEnum = z.enum(FREQUENCY_VALUES as [string, ...string[]]);
const doctorPrescriptionStatusEnum = z.enum(
  PRESCRIPTION_STATUS_VALUES as [PrescriptionStatus, ...PrescriptionStatus[]],
);

const doctorOptionalDuration = z.preprocess(
  (val) => {
    if (val === '' || val === null || val === undefined) return val === '' ? null : val;
    return Number(val);
  },
  z.number().int().min(1).max(3650).nullable().optional(),
);

const doctorMedicationCreateSchema = z.object({
  name: z.string().trim().min(2, 'Medicine name must be at least 2 characters.').max(120),
  dosage: z.string().trim().min(1, 'Dosage is required.').max(80),
  frequency: doctorFrequencyEnum.optional(),
  scheduleLabel: z.string().trim().min(2).max(100).optional(),
  reminderTime: z.string().trim().regex(TIME_REGEX, 'Use HH:MM format').optional(),
  reminderTimes: z
    .array(z.string().trim().regex(TIME_REGEX, 'Use HH:MM format'))
    .min(1)
    .max(12)
    .optional(),
  startDate: z.string().trim().max(10).nullable().optional(),
  endDate: z.string().trim().max(10).nullable().optional(),
  durationDays: doctorOptionalDuration,
  instructions: z.string().trim().max(500).nullable().optional(),
  status: doctorPrescriptionStatusEnum.optional(),
  discontinuedReason: z.string().trim().max(400).nullable().optional(),
});

const doctorMedicationUpdateSchema = doctorMedicationCreateSchema.partial().extend({
  isActive: z.boolean().optional(),
});

// Unified Medication Management dataset scoped strictly to the doctor's assigned patients
router.get('/medications', async (req: AuthRequest, res) => {
  try {
    const doctorId = req.dbUser!.doctorId!;
    const rawPatientId = req.query['patientId'];
    let filterPatientId: number | null = null;
    if (typeof rawPatientId === 'string' && rawPatientId.trim() !== '') {
      const parsedId = Number(rawPatientId);
      if (!Number.isInteger(parsedId) || parsedId <= 0) {
        res.status(400).json({ error: 'Invalid patientId filter.' });
        return;
      }
      if (!(await assertDoctorAssignment(doctorId, parsedId))) {
        res.status(403).json({ error: 'Forbidden: Patient is not assigned to your care list.' });
        return;
      }
      filterPatientId = parsedId;
    }

    const assignedPatients = await db
      .select({
        patientId: patients.id,
        userId: patients.userId,
        fullName: users.fullName,
        email: users.email,
        age: patients.age,
        gender: patients.gender,
        healthStatus: patients.healthStatus,
      })
      .from(doctorPatientAssignments)
      .innerJoin(patients, eq(doctorPatientAssignments.patientId, patients.id))
      .innerJoin(users, eq(patients.userId, users.id))
      .where(
        and(
          eq(doctorPatientAssignments.doctorId, doctorId),
          eq(doctorPatientAssignments.isActive, true),
        ),
      );

    assignedPatients.sort((a, b) => a.fullName.localeCompare(b.fullName));

    const targetPatientIds = filterPatientId
      ? [filterPatientId]
      : assignedPatients.map((p) => p.patientId);

    if (targetPatientIds.length === 0) {
      res.json({
        patients: assignedPatients,
        medications: [],
        medicationLogs: [],
        historyEvents: [],
      });
      return;
    }

    const [medRows, logRows] = await Promise.all([
      db
        .select()
        .from(medications)
        .where(inArray(medications.patientId, targetPatientIds))
        .orderBy(desc(medications.createdAt)),
      db
        .select()
        .from(medicationLogs)
        .where(inArray(medicationLogs.patientId, targetPatientIds))
        .orderBy(desc(medicationLogs.createdAt))
        .limit(1000),
    ]);

    const doctorNameMap = await getDoctorNameMap(medRows.map((m) => m.doctorId));
    const patientMap = new Map(assignedPatients.map((p) => [p.patientId, p]));

    const enrichedMeds = medRows.map((m) => {
      const patient = patientMap.get(m.patientId);
      return {
        ...m,
        patientName: patient?.fullName ?? null,
        patientEmail: patient?.email ?? null,
        doctorName: m.doctorId ? (doctorNameMap.get(m.doctorId) ?? null) : null,
      };
    });

    const medMap = new Map(enrichedMeds.map((m) => [m.id, m]));
    const medIdStrings = enrichedMeds.map((m) => String(m.id));

    const historyRows =
      medIdStrings.length > 0
        ? await db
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
            .limit(300)
        : [];

    const historyEvents = historyRows.map((row) => {
      const medIdNum = Number(row.targetId);
      const med = Number.isInteger(medIdNum) ? medMap.get(medIdNum) : undefined;
      return {
        id: row.id,
        medicationId: Number.isInteger(medIdNum) ? medIdNum : 0,
        medicationName: med?.name ?? null,
        patientId: med?.patientId ?? null,
        patientName: med?.patientName ?? null,
        actorName:
          row.actorName ??
          (row.actorRole === 'doctor' ? 'Clinician' : row.actorRole === 'patient' ? 'Patient' : 'System'),
        actorRole: row.actorRole,
        action: row.action,
        details: row.details,
        createdAt: row.createdAt.toISOString(),
      };
    });

    res.json({
      patients: assignedPatients,
      medications: enrichedMeds,
      medicationLogs: logRows,
      historyEvents,
    });
  } catch (error) {
    console.error('Doctor medication management load failed:', error);
    res.status(500).json({ error: 'Unable to load medication management records.' });
  }
});

// Create medication prescription for an assigned patient
router.post('/patients/:patientId/medications', async (req: AuthRequest, res) => {
  try {
    const doctorId = req.dbUser!.doctorId!;
    const doctorName = req.dbUser!.fullName;
    const patientId = Number(req.params['patientId']);
    if (!Number.isInteger(patientId) || patientId <= 0) {
      res.status(400).json({ error: 'Invalid patient id.' });
      return;
    }
    if (!(await assertDoctorAssignment(doctorId, patientId))) {
      res.status(403).json({ error: 'Forbidden: Patient is not assigned to you.' });
      return;
    }

    const parsed = doctorMedicationCreateSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid medication details.' });
      return;
    }
    const d = parsed.data;
    if ((!d.reminderTimes || d.reminderTimes.length === 0) && !d.reminderTime) {
      res.status(400).json({ error: 'Provide at least one reminder time (HH:MM).' });
      return;
    }

    const times = normalizeReminderTimes(d.reminderTimes, d.reminderTime);
    const frequency = normalizeFrequency(d.frequency);
    const scheduleLabel = d.scheduleLabel?.trim() || getDefaultScheduleLabel(frequency);
    const status: PrescriptionStatus = d.status ?? 'active';
    const isActive = status === 'active';
    const now = new Date();
    const discontinuedAt = status === 'discontinued' ? now : null;
    const discontinuedReason =
      status === 'discontinued' ? d.discontinuedReason?.trim() || null : null;

    const window = resolveScheduleWindow(
      {
        startDate: d.startDate ?? null,
        endDate: d.endDate ?? null,
        durationDays: d.durationDays ?? null,
      },
      true,
    );
    if (window.error) {
      res.status(400).json({ error: window.error });
      return;
    }

    const [created] = await db
      .insert(medications)
      .values({
        patientId,
        doctorId,
        name: d.name,
        dosage: d.dosage,
        scheduleLabel,
        frequency,
        reminderTime: times[0],
        reminderTimes: JSON.stringify(times),
        startDate: window.startDate,
        endDate: window.endDate,
        durationDays: window.durationDays,
        instructions: d.instructions?.trim() || null,
        status,
        isActive,
        discontinuedAt,
        discontinuedReason,
        updatedAt: now,
      })
      .returning();

    const formattedTimes = times.map(formatDisplayTime).join(', ');
    const patientUserRows = await db
      .select({ userId: patients.userId, fullName: users.fullName })
      .from(patients)
      .innerJoin(users, eq(patients.userId, users.id))
      .where(eq(patients.id, patientId))
      .limit(1);

    if (patientUserRows[0]) {
      const windowNote = [
        window.startDate ? `from ${window.startDate}` : '',
        window.endDate ? `to ${window.endDate}` : 'ongoing',
      ]
        .filter(Boolean)
        .join(' ');
      const [notif] = await db
        .insert(notifications)
        .values({
          userId: patientUserRows[0].userId,
          title: `New Prescription: ${d.name}`,
          message: `${doctorName} prescribed ${d.name} (${d.dosage}) · ${scheduleLabel} at ${formattedTimes}${
            windowNote ? ` (${windowNote})` : ''
          }.${d.instructions?.trim() ? ` Instructions: ${d.instructions.trim()}` : ''}`,
          category: 'medication',
          severity: 'info',
        })
        .returning();
      emitToUser(patientUserRows[0].userId, 'notification:new', notif);
    }

    await db.insert(activityLogs).values({
      actorUserId: req.dbUser!.id,
      actorRole: 'doctor',
      action: 'medication_schedule_prescribed',
      targetType: 'medication',
      targetId: String(created.id),
      details: `Prescribed ${created.name} (${created.dosage}) · ${scheduleLabel} at ${formattedTimes} · status: ${status}${
        window.startDate ? ` · start ${window.startDate}` : ''
      }${window.endDate ? ` · end ${window.endDate}` : ''}`,
    });

    emitToPatient(patientId, 'medication:updated', { patientId, medicationId: created.id });
    emitToDoctor(doctorId, 'medication:updated', { patientId, medicationId: created.id });

    if (status === 'active') {
      await checkDueRemindersForPatient(patientId);
    }

    res.status(201).json({
      medication: {
        ...created,
        doctorName,
        patientName: patientUserRows[0]?.fullName ?? null,
      },
    });
  } catch (error) {
    console.error('Create medication failed:', error);
    res.status(500).json({ error: 'Unable to save medication schedule.' });
  }
});

// Update prescription details, reminder timings, or status (with audit diff & targeted patient notifications)
router.patch('/medications/:medId', async (req: AuthRequest, res) => {
  try {
    const doctorId = req.dbUser!.doctorId!;
    const doctorName = req.dbUser!.fullName;
    const medId = Number(req.params['medId']);
    if (!Number.isInteger(medId) || medId <= 0) {
      res.status(400).json({ error: 'Invalid medication id.' });
      return;
    }

    const rows = await db
      .select()
      .from(medications)
      .where(eq(medications.id, medId))
      .limit(1);
    const med = rows[0];
    if (!med) {
      res.status(404).json({ error: 'Medication not found.' });
      return;
    }
    if (!(await assertDoctorAssignment(doctorId, med.patientId))) {
      res.status(403).json({ error: 'Forbidden: Patient is not assigned to you.' });
      return;
    }

    const parsed = doctorMedicationUpdateSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid medication update.' });
      return;
    }
    const d = parsed.data;
    const rawBody = (req.body ?? {}) as Record<string, unknown>;

    const prevStatus = normalizePrescriptionStatus(med);
    const prevTimes = getReminderTimes(med);

    let nextStatus: PrescriptionStatus = prevStatus;
    let nextIsActive = med.isActive;
    if (d.status !== undefined) {
      nextStatus = d.status;
      nextIsActive = nextStatus === 'active';
    } else if (d.isActive !== undefined) {
      nextIsActive = d.isActive;
      nextStatus = d.isActive ? 'active' : prevStatus === 'active' ? 'paused' : prevStatus;
    }

    const now = new Date();
    const updates: Partial<typeof medications.$inferInsert> = {
      updatedAt: now,
      status: nextStatus,
      isActive: nextIsActive,
    };

    if (nextStatus === 'discontinued' && prevStatus !== 'discontinued') {
      updates.discontinuedAt = now;
      updates.discontinuedReason = d.discontinuedReason?.trim() || med.discontinuedReason || null;
    } else if (nextStatus === 'discontinued' && 'discontinuedReason' in rawBody) {
      updates.discontinuedReason = d.discontinuedReason?.trim() || null;
    } else if (nextStatus !== 'discontinued' && prevStatus === 'discontinued') {
      updates.discontinuedAt = null;
      updates.discontinuedReason = null;
    }

    if (d.name !== undefined) updates.name = d.name;
    if (d.dosage !== undefined) updates.dosage = d.dosage;
    if (d.frequency !== undefined) {
      const freq = normalizeFrequency(d.frequency);
      updates.frequency = freq;
      if (d.scheduleLabel === undefined) {
        updates.scheduleLabel = getDefaultScheduleLabel(freq);
      }
    }
    if (d.scheduleLabel !== undefined) updates.scheduleLabel = d.scheduleLabel;

    let nextTimes = prevTimes;
    if (d.reminderTimes !== undefined || d.reminderTime !== undefined) {
      nextTimes = normalizeReminderTimes(
        d.reminderTimes ?? (d.reminderTime ? [d.reminderTime] : med.reminderTimes),
        d.reminderTime ?? med.reminderTime,
      );
      updates.reminderTime = nextTimes[0];
      updates.reminderTimes = JSON.stringify(nextTimes);
    }
    if ('instructions' in rawBody) {
      updates.instructions = d.instructions?.trim() || null;
    }

    if ('startDate' in rawBody || 'endDate' in rawBody || 'durationDays' in rawBody) {
      const nextStart = 'startDate' in rawBody ? (d.startDate ?? null) : med.startDate;
      const nextEnd =
        'endDate' in rawBody
          ? (d.endDate ?? null)
          : 'durationDays' in rawBody
            ? null
            : med.endDate;
      const nextDuration = 'durationDays' in rawBody ? (d.durationDays ?? null) : med.durationDays;
      const window = resolveScheduleWindow(
        { startDate: nextStart, endDate: nextEnd, durationDays: nextDuration },
        false,
      );
      if (window.error) {
        res.status(400).json({ error: window.error });
        return;
      }
      updates.startDate = window.startDate;
      updates.endDate = window.endDate;
      updates.durationDays = window.durationDays;
    }

    const [updated] = await db
      .update(medications)
      .set(updates)
      .where(eq(medications.id, medId))
      .returning();

    // Compute descriptive field-level diff for history & patient notification
    const changes: string[] = [];
    let dosageOrTimingChanged = false;
    if (updated.name !== med.name) {
      changes.push(`medicine "${med.name}" -> "${updated.name}"`);
    }
    if (updated.dosage !== med.dosage) {
      changes.push(`dosage ${med.dosage} -> ${updated.dosage}`);
      dosageOrTimingChanged = true;
    }
    if (updated.frequency !== med.frequency) {
      changes.push(`frequency ${med.scheduleLabel} -> ${updated.scheduleLabel}`);
    }
    if (prevTimes.join(',') !== nextTimes.join(',')) {
      changes.push(
        `timings ${prevTimes.map(formatDisplayTime).join(', ')} -> ${nextTimes
          .map(formatDisplayTime)
          .join(', ')}`,
      );
      dosageOrTimingChanged = true;
    }
    if ((updated.startDate ?? null) !== (med.startDate ?? null)) {
      changes.push(`start date ${med.startDate ?? 'unset'} -> ${updated.startDate ?? 'unset'}`);
    }
    if ((updated.endDate ?? null) !== (med.endDate ?? null)) {
      changes.push(`end date ${med.endDate ?? 'ongoing'} -> ${updated.endDate ?? 'ongoing'}`);
    }
    if ((updated.instructions ?? null) !== (med.instructions ?? null)) {
      changes.push('instructions updated');
    }
    if (nextStatus !== prevStatus) {
      changes.push(`status ${prevStatus} -> ${nextStatus}`);
    }

    const newlyDiscontinued = nextStatus === 'discontinued' && prevStatus !== 'discontinued';
    const newlyReactivated =
      nextStatus === 'active' && (prevStatus === 'discontinued' || prevStatus === 'paused');

    const auditAction = newlyDiscontinued
      ? 'medication_schedule_discontinued'
      : newlyReactivated
        ? 'medication_schedule_reactivated'
        : 'medication_schedule_updated';

    const detailSummary =
      changes.length > 0
        ? `${updated.name}: ${changes.join('; ')}${
            newlyDiscontinued && updated.discontinuedReason
              ? ` (Reason: ${updated.discontinuedReason})`
              : ''
          }`
        : `${updated.name}: reviewed prescription (${nextStatus})`;

    await db.insert(activityLogs).values({
      actorUserId: req.dbUser!.id,
      actorRole: 'doctor',
      action: auditAction,
      targetType: 'medication',
      targetId: String(medId),
      details: detailSummary,
    });

    if (changes.length > 0) {
      const patientUserRows = await db
        .select({ userId: patients.userId })
        .from(patients)
        .where(eq(patients.id, med.patientId))
        .limit(1);

      if (patientUserRows[0]) {
        let title = `Prescription Modified: ${updated.name}`;
        let severity: 'info' | 'warning' = 'info';
        let message = `${doctorName} updated ${updated.name}: ${changes.join('; ')}.`;

        if (newlyDiscontinued) {
          title = `Prescription Discontinued: ${updated.name}`;
          severity = 'warning';
          message = `${doctorName} discontinued ${updated.name} (${updated.dosage}).${
            updated.discontinuedReason ? ` Reason: ${updated.discontinuedReason}.` : ''
          } Past reminder records remain saved in your Medication History.`;
        } else if (dosageOrTimingChanged) {
          title = `Dosage or Timing Updated: ${updated.name}`;
          severity = 'warning';
          message = `${doctorName} changed ${updated.name}: ${changes.join('; ')}. Please review your updated schedule in Medication & Care.`;
        } else if (newlyReactivated) {
          title = `Prescription Reactivated: ${updated.name}`;
          severity = 'info';
          message = `${doctorName} reactivated ${updated.name} (${updated.dosage}) at ${nextTimes
            .map(formatDisplayTime)
            .join(', ')}.`;
        }

        const [notif] = await db
          .insert(notifications)
          .values({
            userId: patientUserRows[0].userId,
            title,
            message,
            category: 'medication',
            severity,
          })
          .returning();
        emitToUser(patientUserRows[0].userId, 'notification:new', notif);
      }
    }

    emitToPatient(med.patientId, 'medication:updated', {
      patientId: med.patientId,
      medicationId: medId,
    });
    emitToDoctor(doctorId, 'medication:updated', {
      patientId: med.patientId,
      medicationId: medId,
    });

    if (
      nextStatus === 'active' &&
      (dosageOrTimingChanged ||
        newlyReactivated ||
        'startDate' in rawBody ||
        'endDate' in rawBody ||
        'durationDays' in rawBody)
    ) {
      await checkDueRemindersForPatient(med.patientId);
    }

    const nameMap = await getDoctorNameMap([updated.doctorId]);
    res.json({
      medication: {
        ...updated,
        doctorName: updated.doctorId ? (nameMap.get(updated.doctorId) ?? doctorName) : doctorName,
      },
    });
  } catch (error) {
    console.error('Update medication failed:', error);
    res.status(500).json({ error: 'Unable to update medication.' });
  }
});

// Soft-discontinue medication prescription (never hard-deletes rows or cascades away logs)
router.delete('/medications/:medId', async (req: AuthRequest, res) => {
  try {
    const doctorId = req.dbUser!.doctorId!;
    const doctorName = req.dbUser!.fullName;
    const medId = Number(req.params['medId']);
    if (!Number.isInteger(medId) || medId <= 0) {
      res.status(400).json({ error: 'Invalid medication id.' });
      return;
    }

    const rows = await db
      .select()
      .from(medications)
      .where(eq(medications.id, medId))
      .limit(1);
    const med = rows[0];
    if (!med) {
      res.status(404).json({ error: 'Medication not found.' });
      return;
    }
    if (!(await assertDoctorAssignment(doctorId, med.patientId))) {
      res.status(403).json({ error: 'Forbidden: Patient is not assigned to you.' });
      return;
    }

    const rawBody = (req.body ?? {}) as Record<string, unknown>;
    const rawReason =
      typeof rawBody['discontinuedReason'] === 'string'
        ? rawBody['discontinuedReason']
        : typeof rawBody['reason'] === 'string'
          ? rawBody['reason']
          : typeof req.query['reason'] === 'string'
            ? req.query['reason']
            : '';
    const cleanedReason = rawReason.trim().slice(0, 400);

    const wasDiscontinued = normalizePrescriptionStatus(med) === 'discontinued';
    const now = new Date();
    const [updated] = await db
      .update(medications)
      .set({
        status: 'discontinued',
        isActive: false,
        discontinuedAt: med.discontinuedAt ?? now,
        discontinuedReason: cleanedReason || med.discontinuedReason || 'Discontinued by clinician',
        updatedAt: now,
      })
      .where(eq(medications.id, medId))
      .returning();

    if (!wasDiscontinued) {
      await db.insert(activityLogs).values({
        actorUserId: req.dbUser!.id,
        actorRole: 'doctor',
        action: 'medication_schedule_discontinued',
        targetType: 'medication',
        targetId: String(medId),
        details: `Discontinued ${med.name} (${med.dosage})${
          cleanedReason ? ` — Reason: ${cleanedReason}` : ''
        }`,
      });

      const patientUserRows = await db
        .select({ userId: patients.userId })
        .from(patients)
        .where(eq(patients.id, med.patientId))
        .limit(1);
      if (patientUserRows[0]) {
        const [notif] = await db
          .insert(notifications)
          .values({
            userId: patientUserRows[0].userId,
            title: `Prescription Discontinued: ${med.name}`,
            message: `${doctorName} discontinued ${med.name} (${med.dosage}).${
              cleanedReason ? ` Reason: ${cleanedReason}.` : ''
            } Past reminder records remain saved in your Medication History.`,
            category: 'medication',
            severity: 'warning',
          })
          .returning();
        emitToUser(patientUserRows[0].userId, 'notification:new', notif);
      }
    }

    emitToPatient(med.patientId, 'medication:updated', {
      patientId: med.patientId,
      medicationId: medId,
    });
    emitToDoctor(doctorId, 'medication:updated', {
      patientId: med.patientId,
      medicationId: medId,
    });

    res.json({ discontinued: true, medication: updated, id: medId });
  } catch (error) {
    console.error('Discontinue medication failed:', error);
    res.status(500).json({ error: 'Unable to discontinue medication.' });
  }
});

// Acknowledge or resolve patient SOS event
router.patch('/sos/:sosId', async (req: AuthRequest, res) => {
  try {
    const doctorId = req.dbUser!.doctorId!;
    const sosId = Number(req.params['sosId']);
    const schema = z.object({
      status: z.enum(['acknowledged', 'resolved']),
      notes: z.string().trim().max(600).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid SOS update payload.' });
      return;
    }

    const rows = await db
      .select()
      .from(sosEvents)
      .where(eq(sosEvents.id, sosId))
      .limit(1);
    const sos = rows[0];
    if (!sos) {
      res.status(404).json({ error: 'SOS event not found.' });
      return;
    }
    if (!(await assertDoctorAssignment(doctorId, sos.patientId))) {
      res.status(403).json({ error: 'Forbidden: Patient is not assigned to you.' });
      return;
    }

    const [updated] = await db
      .update(sosEvents)
      .set({
        status: parsed.data.status,
        acknowledgedBy: req.dbUser!.id,
        acknowledgedAt: new Date(),
        notes: parsed.data.notes ?? sos.notes,
        hapticAckSent: true,
      })
      .where(eq(sosEvents.id, sosId))
      .returning();

    if (parsed.data.status === 'resolved') {
      await db
        .update(patients)
        .set({ healthStatus: 'attention' })
        .where(eq(patients.id, sos.patientId));
    }

    const patientUserRows = await db
      .select({ userId: patients.userId })
      .from(patients)
      .where(eq(patients.id, sos.patientId))
      .limit(1);
    if (patientUserRows[0]) {
      const [notif] = await db
        .insert(notifications)
        .values({
          userId: patientUserRows[0].userId,
          title: `Clinician ${parsed.data.status === 'resolved' ? 'Resolved' : 'Acknowledged'} Your SOS`,
          message: `Dr. ${req.dbUser!.fullName} responded to your SOS signal.${parsed.data.notes ? ` Note: "${parsed.data.notes}"` : ''}`,
          category: 'sos',
          severity: 'info',
        })
        .returning();
      emitToUser(patientUserRows[0].userId, 'notification:new', notif);
    }

    emitToPatient(sos.patientId, 'sos:updated', updated);
    emitToAdmins('sos:updated', updated);

    res.json({ sos: updated });
  } catch (error) {
    console.error('Update SOS event failed:', error);
    res.status(500).json({ error: 'Unable to update SOS event.' });
  }
});

router.post('/patients/:patientId/notes', async (req: AuthRequest, res) => {
  try {
    const doctorId = req.dbUser!.doctorId!;
    const patientId = Number(req.params['patientId']);

    if (!(await assertDoctorAssignment(doctorId, patientId))) {
      res.status(403).json({ error: 'Forbidden: Patient is not assigned to you.' });
      return;
    }

    const schema = z.object({
      note: z.string().trim().min(2, 'Clinical note is required').max(2000),
      followUpAction: z.string().trim().max(500).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid note payload.' });
      return;
    }

    const [created] = await db
      .insert(doctorNotes)
      .values({
        patientId,
        doctorId,
        note: parsed.data.note,
        followUpAction: parsed.data.followUpAction || null,
      })
      .returning();

    const patientUserRows = await db
      .select({ userId: patients.userId })
      .from(patients)
      .where(eq(patients.id, patientId))
      .limit(1);

    if (patientUserRows[0]) {
      const [notif] = await db
        .insert(notifications)
        .values({
          userId: patientUserRows[0].userId,
          title: `New Note from ${req.dbUser!.fullName}`,
          message: parsed.data.note,
          category: 'doctor_update',
          severity: 'info',
        })
        .returning();
      emitToUser(patientUserRows[0].userId, 'notification:new', notif);
    }

    res.status(201).json({ note: { ...created, doctorName: req.dbUser!.fullName } });
  } catch (error) {
    console.error('Add doctor note failed:', error);
    res.status(500).json({ error: 'Unable to save clinical note.' });
  }
});

router.post('/patients/:patientId/simulator/start', async (req: AuthRequest, res) => {
  try {
    const doctorId = req.dbUser!.doctorId!;
    const patientId = Number(req.params['patientId']);
    if (!(await assertDoctorAssignment(doctorId, patientId))) {
      res.status(403).json({ error: 'Forbidden: Patient is not assigned to you.' });
      return;
    }

    const schema = z.object({ scenario: z.enum(simulationScenarios).default('circadian') });
    const parsed = schema.safeParse(req.body ?? {});
    const scenario: SimulationScenario = parsed.success ? parsed.data.scenario : 'circadian';

    let devs = await db
      .select()
      .from(wearableDevices)
      .where(eq(wearableDevices.patientId, patientId))
      .limit(1);
    let device = devs[0];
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
    console.error('Doctor simulator start failed:', error);
    res.status(500).json({ error: 'Unable to start wearable simulator.' });
  }
});

router.post('/patients/:patientId/simulator/stop', async (req: AuthRequest, res) => {
  try {
    const doctorId = req.dbUser!.doctorId!;
    const patientId = Number(req.params['patientId']);
    if (!(await assertDoctorAssignment(doctorId, patientId))) {
      res.status(403).json({ error: 'Forbidden: Patient is not assigned to you.' });
      return;
    }
    const sim = await stopSimulation(patientId, req.dbUser!.id);
    res.json(sim);
  } catch (error) {
    console.error('Doctor simulator stop failed:', error);
    res.status(500).json({ error: 'Unable to stop wearable simulator.' });
  }
});

router.post('/patients/:patientId/simulator/anomaly', async (req: AuthRequest, res) => {
  try {
    const doctorId = req.dbUser!.doctorId!;
    const patientId = Number(req.params['patientId']);
    if (!(await assertDoctorAssignment(doctorId, patientId))) {
      res.status(403).json({ error: 'Forbidden: Patient is not assigned to you.' });
      return;
    }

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

    let devs = await db
      .select()
      .from(wearableDevices)
      .where(eq(wearableDevices.patientId, patientId))
      .limit(1);
    let device = devs[0];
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
    console.error('Doctor anomaly generation failed:', error);
    res.status(500).json({ error: 'Unable to generate abnormal reading.' });
  }
});

router.patch('/profile', async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      fullName: z.string().trim().min(2).max(120),
      phoneNumber: z.string().trim().min(6).max(30),
      specialization: z.string().trim().min(2).max(120),
      hospitalClinic: z.string().trim().min(2).max(160),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile fields.' });
      return;
    }

    await db
      .update(users)
      .set({
        fullName: parsed.data.fullName,
        phoneNumber: parsed.data.phoneNumber,
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.dbUser!.id));

    await db
      .update(doctors)
      .set({
        specialization: parsed.data.specialization,
        hospitalClinic: parsed.data.hospitalClinic,
      })
      .where(eq(doctors.id, req.dbUser!.doctorId!));

    res.json({ ok: true });
  } catch (error) {
    console.error('Doctor profile update failed:', error);
    res.status(500).json({ error: 'Unable to update doctor profile.' });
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
  } catch {
    res.status(500).json({ error: 'Unable to mark notification read.' });
  }
});

router.patch('/notifications/read-all', async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.dbUser!.id));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Unable to mark notifications read.' });
  }
});

export default router;
