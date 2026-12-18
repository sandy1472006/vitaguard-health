import crypto from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  activityLogs,
  doctorPatientAssignments,
  doctors,
  notifications,
  patients,
  sosEvents,
  users,
  wearableDevices,
} from '../db/schema.ts';
import { hashSecretToken } from '../lib/security.ts';
import { processAndStoreReading } from '../services/alertEngine.ts';
import { emitToAdmins, emitToDoctor, emitToPatient, emitToUser } from '../services/realtime.ts';

const router = Router();

const hardwareIngestSchema = z.object({
  heartRate: z.number().int().min(0).max(240),
  spo2: z.number().min(0).max(100),
  bodyTemperature: z.number().min(0).max(43).default(36.7),
  skinTemperature: z.number().min(0).max(43).nullable().optional(),
  respiratoryRate: z.number().min(0).max(60).nullable().optional(),
  systolicBp: z.number().int().min(0).max(240).default(120),
  diastolicBp: z.number().int().min(0).max(150).default(80),
  steps: z.number().int().min(0).max(100000).default(0),
  activityLevel: z.enum(['resting', 'light', 'moderate', 'active']).default('moderate'),
  sleepContext: z.enum(['awake_rest', 'sleep_rest', 'active']).optional(),
  environmentalPm25: z.number().min(0).max(1000).nullable().optional(),
  environmentalMq9Ppm: z.number().min(0).max(1000).nullable().optional(),
  clientObservationId: z.string().trim().max(120).optional(),
  recordedAt: z.string().datetime().optional(),
  triggerSos: z.boolean().optional(),
  batteryLevel: z.number().int().min(0).max(100).optional(),
});

// Modular endpoint for ESP32 + MAX30102 + IMU + LoRa hardware devices
router.post('/ingest', async (req, res) => {
  try {
    const deviceIdentifier = req.header('X-Device-ID')?.trim();
    const deviceKey = req.header('X-Device-Key')?.trim();

    if (!deviceIdentifier || !deviceKey) {
      res.status(401).json({ error: 'Missing X-Device-ID or X-Device-Key header.' });
      return;
    }

    const rows = await db
      .select()
      .from(wearableDevices)
      .where(eq(wearableDevices.deviceIdentifier, deviceIdentifier))
      .limit(1);

    const device = rows[0];
    if (!device) {
      res.status(404).json({ error: 'Registered wearable device not found.' });
      return;
    }

    const envIngestKey = process.env['WEARABLE_INGEST_KEY']?.trim();
    const keyHash = hashSecretToken(deviceKey);

    let authorized = false;
    if (device.apiKeyHash) {
      const a = Buffer.from(keyHash, 'utf8');
      const b = Buffer.from(device.apiKeyHash, 'utf8');
      authorized = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else if (envIngestKey) {
      const a = Buffer.from(deviceKey, 'utf8');
      const b = Buffer.from(envIngestKey, 'utf8');
      authorized = a.length === b.length && crypto.timingSafeEqual(a, b);
    }

    if (!authorized) {
      res.status(401).json({ error: 'Invalid device ingestion key.' });
      return;
    }

    if (!device.patientId) {
      res.status(400).json({ error: 'Device is not associated with a patient yet.' });
      return;
    }

    const parsed = hardwareIngestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid sensor reading payload.' });
      return;
    }

    const now = new Date();
    await db
      .update(wearableDevices)
      .set({
        ...(parsed.data.batteryLevel !== undefined ? { batteryLevel: parsed.data.batteryLevel } : {}),
        ...(parsed.data.triggerSos ? { lastSosAt: now, lastHapticAt: now } : {}),
        isSimulated: false,
        operatingMode: 'hardware',
        connectionStatus: 'connected',
      })
      .where(eq(wearableDevices.id, device.id));

    const result = await processAndStoreReading({
      patientId: device.patientId,
      deviceId: device.id,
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
      sensorSource: 'esp32_ppg_imu',
      clientObservationId: parsed.data.clientObservationId ?? null,
      recordedAt: parsed.data.recordedAt,
      environmentalPm25: parsed.data.environmentalPm25 ?? null,
      environmentalMq9Ppm: parsed.data.environmentalMq9Ppm ?? null,
      isSimulated: false,
    });

    let hardwareSos = null;
    if (parsed.data.triggerSos) {
      const [sos] = await db
        .insert(sosEvents)
        .values({
          patientId: device.patientId,
          triggerSource: 'hardware_sos',
          status: 'active',
          notes: `Hardware SOS button pressed on ${device.deviceIdentifier}`,
          hapticAckSent: true,
        })
        .returning();
      hardwareSos = sos;

      const patRows = await db
        .select({ userId: patients.userId, fullName: users.fullName })
        .from(patients)
        .innerJoin(users, eq(patients.userId, users.id))
        .where(eq(patients.id, device.patientId))
        .limit(1);

      const assignRows = await db
        .select({ doctorId: doctors.id, doctorUserId: doctors.userId })
        .from(doctorPatientAssignments)
        .innerJoin(doctors, eq(doctorPatientAssignments.doctorId, doctors.id))
        .where(
          and(
            eq(doctorPatientAssignments.patientId, device.patientId),
            eq(doctorPatientAssignments.isActive, true),
          ),
        )
        .limit(1);

      if (assignRows[0]) {
        const [notif] = await db
          .insert(notifications)
          .values({
            userId: assignRows[0].doctorUserId,
            title: `HARDWARE SOS: ${patRows[0]?.fullName ?? `Patient #${device.patientId}`}`,
            message: `Wearable device ${device.deviceIdentifier} transmitted a hardware SOS signal.`,
            category: 'sos',
            severity: 'critical',
          })
          .returning();
        emitToUser(assignRows[0].doctorUserId, 'notification:new', notif);
        emitToDoctor(assignRows[0].doctorId, 'sos:new', sos);
      }

      emitToPatient(device.patientId, 'sos:new', sos);
      emitToAdmins('sos:new', sos);

      await db.insert(activityLogs).values({
        actorUserId: patRows[0]?.userId ?? null,
        actorRole: 'device',
        action: 'hardware_sos_triggered',
        targetType: 'sos_event',
        targetId: String(sos.id),
        details: `Hardware SOS from ${device.deviceIdentifier}`,
      });
    }

    res.status(201).json({ ...result, hardwareSos });
  } catch (error) {
    console.error('Hardware wearable ingestion error:', error);
    res.status(500).json({ error: 'Failed to process wearable telemetry.' });
  }
});

router.get('/hardware-guide', (_req, res) => {
  res.json({
    endpoint: '/api/wearables/ingest',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Device-ID': 'ESP32-MAX30102-001',
      'X-Device-Key': '<provisioned-device-key>',
    },
    supportedSensors: [
      'ESP32 Wi-Fi / LoRa MCU + MAX30102 (Heart Rate & SpO2)',
      'DS18B20 / MLX90614 (Skin & Body Temperature)',
      'MPU6050 6-Axis IMU (Activity & Sleep Rest Context)',
      'Hardware SOS Tactile Button + Haptic Motor Ack',
      'MQ-9 / PM2.5 Indoor Environmental Node (Contextual)',
    ],
    samplePayload: {
      heartRate: 76,
      spo2: 98.2,
      bodyTemperature: 36.8,
      skinTemperature: 36.1,
      respiratoryRate: 16,
      systolicBp: 118,
      diastolicBp: 76,
      steps: 4120,
      activityLevel: 'moderate',
      sleepContext: 'awake_rest',
      environmentalPm25: 18.4,
      environmentalMq9Ppm: 8.2,
      clientObservationId: 'esp32_obs_17392819',
      triggerSos: false,
      batteryLevel: 88,
    },
  });
});

export default router;
