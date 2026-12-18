import crypto from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  activityLogs,
  baselineEvents,
  doctorPatientAssignments,
  doctors,
  engineParameters,
  healthAlerts,
  healthReadings,
  healthThresholds,
  notifications,
  patients,
  recheckRequests,
  sosEvents,
  users,
  wearableDevices,
} from '../db/schema.ts';
import { hashSecretToken } from '../lib/security.ts';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth.ts';
import { ensureDefaultThresholds } from '../services/alertEngine.ts';
import { getEngineParameters } from '../services/baselineEngine.ts';
import { emitToPatient, emitToUser } from '../services/realtime.ts';
import { seedHackathonDemoData } from '../services/seed.ts';
import { getSimulationStatus, stopSimulation } from '../services/simulator.ts';

const router = Router();
router.use(requireAuth, requireRole('admin'));

router.get('/overview', async (req: AuthRequest, res) => {
  try {
    const [
      allUsers,
      allDoctors,
      allPatients,
      allAssignments,
      allDevices,
      allAlerts,
      allReadings,
      logs,
      thresholds,
      notifList,
      engineCfg,
      allSos,
      allRechecks,
      recentBaselineEvents,
    ] = await Promise.all([
      db
        .select({
          id: users.id,
          email: users.email,
          role: users.role,
          fullName: users.fullName,
          phoneNumber: users.phoneNumber,
          status: users.status,
          permissions: users.permissions,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(desc(users.createdAt)),
      db
        .select({
          doctorId: doctors.id,
          userId: doctors.userId,
          fullName: users.fullName,
          email: users.email,
          phoneNumber: users.phoneNumber,
          status: users.status,
          specialization: doctors.specialization,
          medicalRegNumber: doctors.medicalRegNumber,
          hospitalClinic: doctors.hospitalClinic,
          approvalStatus: doctors.approvalStatus,
          approvedAt: doctors.approvedAt,
          createdAt: doctors.createdAt,
        })
        .from(doctors)
        .innerJoin(users, eq(doctors.userId, users.id))
        .orderBy(desc(doctors.createdAt)),
      db
        .select({
          patientId: patients.id,
          userId: patients.userId,
          fullName: users.fullName,
          email: users.email,
          phoneNumber: users.phoneNumber,
          status: users.status,
          age: patients.age,
          gender: patients.gender,
          emergencyContact: patients.emergencyContact,
          healthStatus: patients.healthStatus,
          createdAt: patients.createdAt,
        })
        .from(patients)
        .innerJoin(users, eq(patients.userId, users.id))
        .orderBy(desc(patients.createdAt)),
      db
        .select({
          id: doctorPatientAssignments.id,
          doctorId: doctorPatientAssignments.doctorId,
          patientId: doctorPatientAssignments.patientId,
          isActive: doctorPatientAssignments.isActive,
          assignedAt: doctorPatientAssignments.assignedAt,
        })
        .from(doctorPatientAssignments)
        .where(eq(doctorPatientAssignments.isActive, true)),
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
          firmwareVersion: wearableDevices.firmwareVersion,
          hasPpg: wearableDevices.hasPpg,
          hasImu: wearableDevices.hasImu,
          hasHaptic: wearableDevices.hasHaptic,
          hasSosButton: wearableDevices.hasSosButton,
          loraNodeId: wearableDevices.loraNodeId,
          lastSyncAt: wearableDevices.lastSyncAt,
          createdAt: wearableDevices.createdAt,
        })
        .from(wearableDevices)
        .orderBy(desc(wearableDevices.createdAt)),
      db
        .select({
          id: healthAlerts.id,
          patientId: healthAlerts.patientId,
          patientName: users.fullName,
          doctorId: healthAlerts.doctorId,
          parameterName: healthAlerts.parameterName,
          recordedValue: healthAlerts.recordedValue,
          thresholdNote: healthAlerts.thresholdNote,
          severity: healthAlerts.severity,
          alertCategory: healthAlerts.alertCategory,
          status: healthAlerts.status,
          acknowledgementStatus: healthAlerts.acknowledgementStatus,
          dataQuality: healthAlerts.dataQuality,
          isSimulated: healthAlerts.isSimulated,
          createdAt: healthAlerts.createdAt,
        })
        .from(healthAlerts)
        .innerJoin(patients, eq(healthAlerts.patientId, patients.id))
        .innerJoin(users, eq(patients.userId, users.id))
        .orderBy(desc(healthAlerts.createdAt))
        .limit(120),
      db
        .select({
          id: healthReadings.id,
          overallStatus: healthReadings.overallStatus,
          dataStatus: healthReadings.dataStatus,
          news2Score: healthReadings.news2Score,
          isOfflineQueued: healthReadings.isOfflineQueued,
          isSimulated: healthReadings.isSimulated,
          recordedAt: healthReadings.recordedAt,
        })
        .from(healthReadings)
        .orderBy(desc(healthReadings.recordedAt))
        .limit(300),
      db
        .select()
        .from(activityLogs)
        .orderBy(desc(activityLogs.createdAt))
        .limit(80),
      ensureDefaultThresholds(),
      db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, req.dbUser!.id))
        .orderBy(desc(notifications.createdAt))
        .limit(30),
      getEngineParameters(),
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
        .orderBy(desc(sosEvents.createdAt))
        .limit(30),
      db
        .select()
        .from(recheckRequests)
        .orderBy(desc(recheckRequests.createdAt))
        .limit(30),
      db
        .select()
        .from(baselineEvents)
        .orderBy(desc(baselineEvents.createdAt))
        .limit(40),
    ]);

    const docById = new Map(allDoctors.map((d) => [d.doctorId, d]));
    const patById = new Map(allPatients.map((p) => [p.patientId, p]));

    const patientsWithDoctor = allPatients.map((p) => {
      const assignment = allAssignments.find((a) => a.patientId === p.patientId);
      const assignedDoc = assignment ? docById.get(assignment.doctorId) : null;
      return {
        ...p,
        assignedDoctorId: assignedDoc?.doctorId ?? null,
        assignedDoctorName: assignedDoc?.fullName ?? null,
      };
    });

    const devicesWithOwner = allDevices.map((d) => ({
      ...d,
      patientName: d.patientId ? patById.get(d.patientId)?.fullName ?? null : null,
    }));

    const activeSimulations = getSimulationStatus() as Array<{ patientId: number }>;

    const stats = {
      totalPatients: allPatients.length,
      totalDoctors: allDoctors.length,
      pendingApprovals: allDoctors.filter((d) => d.approvalStatus === 'pending').length,
      totalDevices: allDevices.length,
      activeDevices: allDevices.filter((d) => d.connectionStatus !== 'disconnected').length,
      totalAlerts: allAlerts.length,
      openCriticalAlerts: allAlerts.filter((a) => a.status === 'open' && a.severity === 'critical').length,
      activeSosEvents: allSos.filter((s) => s.status === 'active').length,
      pendingRechecks: allRechecks.filter((r) => r.status === 'pending').length,
      activeSimulations: activeSimulations.length,
    };

    res.json({
      stats,
      users: allUsers,
      doctors: allDoctors,
      patients: patientsWithDoctor,
      devices: devicesWithOwner,
      alerts: allAlerts,
      readingsSummary: allReadings,
      logs,
      thresholds,
      notifications: notifList,
      engineParameters: engineCfg,
      sosEvents: allSos,
      recheckRequests: allRechecks,
      baselineEvents: recentBaselineEvents,
    });
  } catch (error) {
    console.error('Admin overview failed:', error);
    res.status(500).json({ error: 'Unable to load administrative overview.' });
  }
});

router.patch('/users/:userId/status', async (req: AuthRequest, res) => {
  try {
    const userId = Number(req.params['userId']);
    if (userId === req.dbUser!.id) {
      res.status(400).json({ error: 'You cannot deactivate your own administrator session.' });
      return;
    }

    const schema = z.object({ status: z.enum(['active', 'deactivated']) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }

    const [updated] = await db
      .update(users)
      .set({ status: parsed.data.status, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning({ id: users.id, status: users.status, fullName: users.fullName });

    await db.insert(activityLogs).values({
      actorUserId: req.dbUser!.id,
      actorRole: 'admin',
      action: `user_${parsed.data.status}`,
      targetType: 'user',
      targetId: String(userId),
      details: `Set account ${updated?.fullName ?? userId} to ${parsed.data.status}`,
    });

    res.json({ user: updated });
  } catch (error) {
    console.error('User status update failed:', error);
    res.status(500).json({ error: 'Unable to update user status.' });
  }
});

router.patch('/users/:userId/permissions', async (req: AuthRequest, res) => {
  try {
    const userId = Number(req.params['userId']);
    const schema = z.object({
      permissions: z.object({
        canSimulateWearable: z.boolean().default(true),
        canExportReports: z.boolean().default(true),
        canManageBaselines: z.boolean().default(false),
        canTriggerSos: z.boolean().default(true),
      }),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid permissions payload.' });
      return;
    }

    const [updated] = await db
      .update(users)
      .set({
        permissions: JSON.stringify(parsed.data.permissions),
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning({ id: users.id, fullName: users.fullName, permissions: users.permissions });

    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    await db.insert(activityLogs).values({
      actorUserId: req.dbUser!.id,
      actorRole: 'admin',
      action: 'user_permissions_updated',
      targetType: 'user',
      targetId: String(userId),
      details: `Updated granular permissions for ${updated.fullName}`,
    });

    res.json({ user: updated });
  } catch (error) {
    console.error('Update permissions failed:', error);
    res.status(500).json({ error: 'Unable to update user permissions.' });
  }
});

router.put('/engine-parameters', async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      ewmaAlpha: z.coerce.number().min(0.02).max(0.5),
      maxDriftPercent: z.coerce.number().min(1).max(25),
      cusumK: z.coerce.number().min(0.1).max(3.0),
      cusumH: z.coerce.number().min(1.5).max(30.0),
      madNoiseThreshold: z.coerce.number().min(1.0).max(20.0),
      staleMinutes: z.coerce.number().int().min(2).max(180),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid engine parameter values.' });
      return;
    }

    await getEngineParameters();
    const [updated] = await db
      .update(engineParameters)
      .set({
        ...parsed.data,
        updatedAt: new Date(),
      })
      .where(eq(engineParameters.key, 'default'))
      .returning();

    await db.insert(activityLogs).values({
      actorUserId: req.dbUser!.id,
      actorRole: 'admin',
      action: 'engine_parameters_updated',
      targetType: 'engine_parameters',
      targetId: 'default',
      details: `Updated adaptive engine: EWMA α=${parsed.data.ewmaAlpha}, maxDrift=${parsed.data.maxDriftPercent}%, CUSUM H=${parsed.data.cusumH}, MAD>${parsed.data.madNoiseThreshold}`,
    });

    res.json({ engineParameters: updated });
  } catch (error) {
    console.error('Engine parameters update failed:', error);
    res.status(500).json({ error: 'Unable to update engine parameters.' });
  }
});

router.patch('/doctors/:doctorId/approval', async (req: AuthRequest, res) => {
  try {
    const doctorId = Number(req.params['doctorId']);
    const schema = z.object({ approvalStatus: z.enum(['approved', 'rejected']) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid approval status.' });
      return;
    }

    const docRows = await db
      .select()
      .from(doctors)
      .where(eq(doctors.id, doctorId))
      .limit(1);
    const doc = docRows[0];
    if (!doc) {
      res.status(404).json({ error: 'Doctor profile not found.' });
      return;
    }

    const [updatedDoc] = await db
      .update(doctors)
      .set({
        approvalStatus: parsed.data.approvalStatus,
        approvedBy: req.dbUser!.id,
        approvedAt: new Date(),
      })
      .where(eq(doctors.id, doctorId))
      .returning();

    await db
      .update(users)
      .set({
        status: parsed.data.approvalStatus === 'approved' ? 'active' : 'rejected',
        updatedAt: new Date(),
      })
      .where(eq(users.id, doc.userId));

    const [notif] = await db
      .insert(notifications)
      .values({
        userId: doc.userId,
        title:
          parsed.data.approvalStatus === 'approved'
            ? 'Clinician Account Approved'
            : 'Clinician Application Declined',
        message:
          parsed.data.approvalStatus === 'approved'
            ? 'Your doctor registration has been verified. You can now monitor assigned patients.'
            : 'Your clinician registration was not approved by the system administrator.',
        category: 'approval',
        severity: parsed.data.approvalStatus === 'approved' ? 'info' : 'warning',
      })
      .returning();

    emitToUser(doc.userId, 'notification:new', notif);

    await db.insert(activityLogs).values({
      actorUserId: req.dbUser!.id,
      actorRole: 'admin',
      action: `doctor_${parsed.data.approvalStatus}`,
      targetType: 'doctor',
      targetId: String(doctorId),
      details: `Doctor #${doctorId} ${parsed.data.approvalStatus}`,
    });

    res.json({ doctor: updatedDoc });
  } catch (error) {
    console.error('Doctor approval update failed:', error);
    res.status(500).json({ error: 'Unable to update doctor approval status.' });
  }
});

router.post('/assignments', async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      patientId: z.number().int().positive(),
      doctorId: z.number().int().positive(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid patientId and doctorId are required.' });
      return;
    }

    const docRows = await db
      .select({
        id: doctors.id,
        userId: doctors.userId,
        approvalStatus: doctors.approvalStatus,
        fullName: users.fullName,
      })
      .from(doctors)
      .innerJoin(users, eq(doctors.userId, users.id))
      .where(eq(doctors.id, parsed.data.doctorId))
      .limit(1);

    const doc = docRows[0];
    if (!doc || doc.approvalStatus !== 'approved') {
      res.status(400).json({ error: 'Selected doctor must be approved before patient assignment.' });
      return;
    }

    const patRows = await db
      .select({ id: patients.id, userId: patients.userId, fullName: users.fullName })
      .from(patients)
      .innerJoin(users, eq(patients.userId, users.id))
      .where(eq(patients.id, parsed.data.patientId))
      .limit(1);

    const pat = patRows[0];
    if (!pat) {
      res.status(404).json({ error: 'Patient not found.' });
      return;
    }

    await db
      .update(doctorPatientAssignments)
      .set({ isActive: false })
      .where(
        and(
          eq(doctorPatientAssignments.patientId, parsed.data.patientId),
          eq(doctorPatientAssignments.isActive, true),
        ),
      );

    const [assignment] = await db
      .insert(doctorPatientAssignments)
      .values({
        doctorId: parsed.data.doctorId,
        patientId: parsed.data.patientId,
        assignedBy: req.dbUser!.id,
        isActive: true,
      })
      .returning();

    const [docNotif] = await db
      .insert(notifications)
      .values({
        userId: doc.userId,
        title: 'New Patient Assigned',
        message: `${pat.fullName} has been assigned to your clinical monitoring panel.`,
        category: 'assignment',
        severity: 'info',
      })
      .returning();
    emitToUser(doc.userId, 'notification:new', docNotif);

    const [patNotif] = await db
      .insert(notifications)
      .values({
        userId: pat.userId,
        title: 'Care Team Assigned',
        message: `${doc.fullName} is now your assigned PulseCare clinician.`,
        category: 'assignment',
        severity: 'info',
      })
      .returning();
    emitToUser(pat.userId, 'notification:new', patNotif);

    await db.insert(activityLogs).values({
      actorUserId: req.dbUser!.id,
      actorRole: 'admin',
      action: 'patient_assigned_to_doctor',
      targetType: 'assignment',
      targetId: String(assignment.id),
      details: `Assigned ${pat.fullName} to ${doc.fullName}`,
    });

    res.status(201).json({ assignment });
  } catch (error) {
    console.error('Patient assignment failed:', error);
    res.status(500).json({ error: 'Unable to assign patient to doctor.' });
  }
});

router.post('/devices', async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      deviceIdentifier: z.string().trim().min(3).max(80),
      deviceName: z.string().trim().min(2).max(100),
      hardwareType: z.enum(['simulated', 'esp32_max30102', 'esp32_ppg_imu_lora', 'smartwatch_api']),
      patientId: z.number().int().positive().nullable().optional(),
      loraNodeId: z.string().trim().max(60).optional(),
      hasPpg: z.boolean().default(true),
      hasImu: z.boolean().default(true),
      hasHaptic: z.boolean().default(true),
      hasSosButton: z.boolean().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid device payload.' });
      return;
    }

    const isSim = parsed.data.hardwareType === 'simulated';
    const rawKey = !isSim ? `pc_dev_${crypto.randomBytes(16).toString('hex')}` : null;

    const [device] = await db
      .insert(wearableDevices)
      .values({
        deviceIdentifier: parsed.data.deviceIdentifier,
        deviceName: parsed.data.deviceName,
        hardwareType: parsed.data.hardwareType,
        patientId: parsed.data.patientId ?? null,
        connectionStatus: 'disconnected',
        operatingMode: isSim ? 'simulation' : 'hardware',
        isSimulated: isSim,
        hasPpg: parsed.data.hasPpg,
        hasImu: parsed.data.hasImu,
        hasHaptic: parsed.data.hasHaptic,
        hasSosButton: parsed.data.hasSosButton,
        loraNodeId: parsed.data.loraNodeId || null,
        apiKeyHash: rawKey ? hashSecretToken(rawKey) : null,
      })
      .returning();

    res.status(201).json({ device, provisionedIngestKey: rawKey });
  } catch (error) {
    console.error('Admin device creation failed:', error);
    res.status(500).json({ error: 'Unable to register wearable device.' });
  }
});

router.patch('/devices/:deviceId/mode', async (req: AuthRequest, res) => {
  try {
    const deviceId = Number(req.params['deviceId']);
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
      .where(eq(wearableDevices.id, deviceId))
      .limit(1);
    const dev = rows[0];
    if (!dev) {
      res.status(404).json({ error: 'Device not found.' });
      return;
    }

    if (dev.patientId && parsed.data.operatingMode !== 'simulation') {
      await stopSimulation(dev.patientId, req.dbUser!.id);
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

    if (dev.patientId) {
      emitToPatient(dev.patientId, 'device:status', {
        deviceId,
        patientId: dev.patientId,
        operatingMode: updated.operatingMode,
        connectionStatus: updated.connectionStatus,
      });
    }

    res.json({ device: updated });
  } catch (error) {
    console.error('Admin device mode switch failed:', error);
    res.status(500).json({ error: 'Unable to update device mode.' });
  }
});

router.patch('/sos/:sosId', async (req: AuthRequest, res) => {
  try {
    const sosId = Number(req.params['sosId']);
    const schema = z.object({
      status: z.enum(['acknowledged', 'resolved']),
      notes: z.string().trim().max(600).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid SOS update.' });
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

    emitToPatient(sos.patientId, 'sos:updated', updated);
    res.json({ sos: updated });
  } catch (error) {
    console.error('Admin SOS triage failed:', error);
    res.status(500).json({ error: 'Unable to update SOS event.' });
  }
});

router.put('/thresholds/:parameterName', async (req: AuthRequest, res) => {
  try {
    const parameterName = req.params['parameterName'];
    const schema = z.object({
      normalMin: z.number(),
      normalMax: z.number(),
      warningMin: z.number().nullable(),
      warningMax: z.number().nullable(),
      criticalMin: z.number().nullable(),
      criticalMax: z.number().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid threshold values.' });
      return;
    }

    const [updated] = await db
      .update(healthThresholds)
      .set({
        ...parsed.data,
        updatedAt: new Date(),
      })
      .where(eq(healthThresholds.parameterName, parameterName))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Threshold parameter not found.' });
      return;
    }

    await db.insert(activityLogs).values({
      actorUserId: req.dbUser!.id,
      actorRole: 'admin',
      action: 'threshold_updated',
      targetType: 'health_thresholds',
      targetId: parameterName,
      details: `Updated demo thresholds for ${parameterName}`,
    });

    res.json({ threshold: updated });
  } catch (error) {
    console.error('Threshold update failed:', error);
    res.status(500).json({ error: 'Unable to update threshold.' });
  }
});

router.post('/demo/seed', async (req: AuthRequest, res) => {
  try {
    const result = await seedHackathonDemoData(req.dbUser!.id);
    res.json({
      message: 'Demo clinical environment initialized.',
      ...result,
    });
  } catch (error) {
    console.error('Demo seed failed:', error);
    res.status(500).json({ error: 'Unable to initialize demo environment.' });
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
  } catch {
    res.status(500).json({ error: 'Unable to update notifications.' });
  }
});

export default router;
