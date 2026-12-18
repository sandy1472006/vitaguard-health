import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  activityLogs,
  doctorPatientAssignments,
  doctors,
  environmentalExposures,
  healthAlerts,
  healthReadings,
  healthThresholds,
  notifications,
  patients,
  recheckRequests,
  symptomCheckins,
  users,
  wearableDevices,
} from '../db/schema.ts';
import { evaluateAndUpdateBaselines, getEngineParameters } from './baselineEngine.ts';
import { runClinicalDecisionFusion } from './clinicalEngine.ts';
import { preprocessObservation } from './preprocessing.ts';
import { emitToAdmins, emitToDoctor, emitToPatient, emitToUser } from './realtime.ts';

export const readingInputSchema = z.object({
  patientId: z.number().int().positive(),
  deviceId: z.number().int().positive().nullable().optional(),
  heartRate: z.number().int().min(0).max(240),
  spo2: z.number().min(0).max(100),
  bodyTemperature: z.number().min(0).max(43).default(36.7),
  skinTemperature: z.number().min(0).max(43).nullable().optional(),
  respiratoryRate: z.number().min(0).max(60).nullable().optional(),
  systolicBp: z.number().int().min(0).max(240).default(118),
  diastolicBp: z.number().int().min(0).max(150).default(76),
  steps: z.number().int().min(0).max(100000).default(0),
  activityLevel: z.enum(['resting', 'light', 'moderate', 'active']).default('moderate'),
  sleepContext: z.enum(['awake_rest', 'sleep_rest', 'active']).optional(),
  sensorSource: z
    .enum(['simulated', 'esp32_ppg_imu', 'dataset_replay', 'manual_recheck'])
    .default('simulated'),
  clientObservationId: z.string().trim().max(120).nullable().optional(),
  recordedAt: z.string().datetime().optional(),
  isOfflineQueued: z.boolean().default(false),
  isMissingPacket: z.boolean().default(false),
  forceNoisy: z.boolean().default(false),
  forceStale: z.boolean().default(false),
  environmentalPm25: z.number().min(0).max(1000).nullable().optional(),
  environmentalMq9Ppm: z.number().min(0).max(1000).nullable().optional(),
  isSimulated: z.boolean().default(false),
});

export type ReadingInput = z.input<typeof readingInputSchema>;

export interface ThresholdRow {
  parameterName: string;
  displayLabel: string;
  unit: string;
  normalMin: number;
  normalMax: number;
  warningMin: number | null;
  warningMax: number | null;
  criticalMin: number | null;
  criticalMax: number | null;
}

const DEFAULT_THRESHOLDS: ThresholdRow[] = [
  {
    parameterName: 'heart_rate',
    displayLabel: 'Heart Rate',
    unit: 'BPM',
    normalMin: 60,
    normalMax: 100,
    warningMin: 52,
    warningMax: 108,
    criticalMin: 45,
    criticalMax: 130,
  },
  {
    parameterName: 'spo2',
    displayLabel: 'Blood Oxygen (SpO2)',
    unit: '%',
    normalMin: 95,
    normalMax: 100,
    warningMin: 92,
    warningMax: null,
    criticalMin: 89,
    criticalMax: null,
  },
  {
    parameterName: 'body_temperature',
    displayLabel: 'Body Temperature',
    unit: '°C',
    normalMin: 36.1,
    normalMax: 37.4,
    warningMin: 35.5,
    warningMax: 37.9,
    criticalMin: 35.0,
    criticalMax: 39.0,
  },
  {
    parameterName: 'respiratory_rate',
    displayLabel: 'Respiratory Rate',
    unit: 'breaths/min',
    normalMin: 12,
    normalMax: 20,
    warningMin: 10,
    warningMax: 23,
    criticalMin: 8,
    criticalMax: 26,
  },
  {
    parameterName: 'systolic_bp',
    displayLabel: 'Systolic Blood Pressure',
    unit: 'mmHg',
    normalMin: 95,
    normalMax: 129,
    warningMin: 88,
    warningMax: 140,
    criticalMin: 80,
    criticalMax: 160,
  },
  {
    parameterName: 'diastolic_bp',
    displayLabel: 'Diastolic Blood Pressure',
    unit: 'mmHg',
    normalMin: 60,
    normalMax: 84,
    warningMin: 54,
    warningMax: 90,
    criticalMin: 48,
    criticalMax: 100,
  },
];

export async function ensureDefaultThresholds(): Promise<ThresholdRow[]> {
  const existing = await db.select().from(healthThresholds);
  if (existing.length >= DEFAULT_THRESHOLDS.length) {
    return existing;
  }

  for (const t of DEFAULT_THRESHOLDS) {
    await db
      .insert(healthThresholds)
      .values({
        ...t,
        isDemoDefault: true,
      })
      .onConflictDoNothing({ target: healthThresholds.parameterName });
  }

  return db.select().from(healthThresholds);
}

interface DetectedAnomaly {
  parameterName: string;
  recordedValue: string;
  thresholdNote: string;
  severity: 'warning' | 'critical';
}

function evaluateValue(
  value: number,
  t: ThresholdRow,
  formattedValue?: string,
): DetectedAnomaly | null {
  const valStr = formattedValue ?? `${value} ${t.unit}`;
  if (t.criticalMin !== null && value < t.criticalMin) {
    return {
      parameterName: t.displayLabel,
      recordedValue: valStr,
      thresholdNote: `Below reference critical threshold (< ${t.criticalMin} ${t.unit})`,
      severity: 'critical',
    };
  }
  if (t.criticalMax !== null && value > t.criticalMax) {
    return {
      parameterName: t.displayLabel,
      recordedValue: valStr,
      thresholdNote: `Above reference critical threshold (> ${t.criticalMax} ${t.unit})`,
      severity: 'critical',
    };
  }
  if (t.warningMin !== null && value < t.warningMin) {
    return {
      parameterName: t.displayLabel,
      recordedValue: valStr,
      thresholdNote: `Below reference warning threshold (< ${t.warningMin} ${t.unit})`,
      severity: 'warning',
    };
  }
  if (t.warningMax !== null && value > t.warningMax) {
    return {
      parameterName: t.displayLabel,
      recordedValue: valStr,
      thresholdNote: `Above reference warning threshold (> ${t.warningMax} ${t.unit})`,
      severity: 'warning',
    };
  }
  if (value < t.normalMin || value > t.normalMax) {
    return {
      parameterName: t.displayLabel,
      recordedValue: valStr,
      thresholdNote: `Outside reference normal range (${t.normalMin}–${t.normalMax} ${t.unit})`,
      severity: 'warning',
    };
  }
  return null;
}

export async function processAndStoreReading(rawInput: ReadingInput) {
  const input = readingInputSchema.parse(rawInput);

  // Deduplication check for offline sync idempotency
  if (input.clientObservationId) {
    const dupRows = await db
      .select()
      .from(healthReadings)
      .where(
        and(
          eq(healthReadings.patientId, input.patientId),
          eq(healthReadings.clientObservationId, input.clientObservationId),
        ),
      )
      .limit(1);
    if (dupRows[0]) {
      return {
        reading: dupRows[0],
        alerts: [],
        deduplicated: true,
        healthStatus: dupRows[0].overallStatus === 'critical' ? 'critical' : 'normal',
      };
    }
  }

  const [thresholdRows, engineParams] = await Promise.all([
    ensureDefaultThresholds(),
    getEngineParameters(),
  ]);
  const byParam = new Map(thresholdRows.map((row) => [row.parameterName, row]));

  const patientRows = await db
    .select({
      patientId: patients.id,
      userId: patients.userId,
      fullName: users.fullName,
      currentStatus: patients.healthStatus,
    })
    .from(patients)
    .innerJoin(users, eq(patients.userId, users.id))
    .where(eq(patients.id, input.patientId))
    .limit(1);

  const patient = patientRows[0];
  if (!patient) {
    throw new Error('Patient record not found');
  }

  // Pull recent readings + recent symptoms + recent environment for full context
  const [recentHistoryRows, recentSymptomRows, recentEnvRows] = await Promise.all([
    db
      .select({
        heartRate: healthReadings.heartRate,
        spo2: healthReadings.spo2,
        respiratoryRate: healthReadings.respiratoryRate,
        skinTemperature: healthReadings.skinTemperature,
        bodyTemperature: healthReadings.bodyTemperature,
        overallStatus: healthReadings.overallStatus,
        recordedAt: healthReadings.recordedAt,
      })
      .from(healthReadings)
      .where(eq(healthReadings.patientId, input.patientId))
      .orderBy(desc(healthReadings.recordedAt))
      .limit(12),
    db
      .select({ severity: symptomCheckins.severity, recordedAt: symptomCheckins.recordedAt })
      .from(symptomCheckins)
      .where(eq(symptomCheckins.patientId, input.patientId))
      .orderBy(desc(symptomCheckins.recordedAt))
      .limit(1),
    db
      .select({ pm25: environmentalExposures.pm25, mq9Ppm: environmentalExposures.mq9Ppm })
      .from(environmentalExposures)
      .where(eq(environmentalExposures.patientId, input.patientId))
      .orderBy(desc(environmentalExposures.recordedAt))
      .limit(1),
  ]);

  const chronologicalHistory = recentHistoryRows.slice().reverse();
  const observationTime = input.recordedAt ? new Date(input.recordedAt) : new Date();

  // STAGE 02: Data Preprocessing & Quality Checks
  const prep = preprocessObservation(
    {
      heartRate: input.heartRate,
      spo2: input.spo2,
      bodyTemperature: input.bodyTemperature,
      skinTemperature: input.skinTemperature,
      respiratoryRate: input.respiratoryRate,
      systolicBp: input.systolicBp,
      diastolicBp: input.diastolicBp,
      activityLevel: input.activityLevel,
      sleepContext: input.sleepContext,
      sensorSource: input.sensorSource,
      recordedAt: observationTime,
      isOfflineQueued: input.isOfflineQueued,
      isMissingPacket: input.isMissingPacket,
      forceNoisy: input.forceNoisy,
      forceStale: input.forceStale,
      madNoiseThreshold: engineParams.madNoiseThreshold,
      staleMinutes: engineParams.staleMinutes,
    },
    chronologicalHistory,
  );

  // STAGE 03: Protected Adaptive Baseline Engine (Dual Anchors + Bounded EWMA + Two-Sided CUSUM)
  const baselineEval = await evaluateAndUpdateBaselines({
    patientId: input.patientId,
    sleepContext: prep.sleepContext,
    dataStatus: prep.dataStatus,
    observations: {
      heart_rate: prep.normalizedHeartRate,
      spo2: prep.normalizedSpo2,
      respiratory_rate: prep.normalizedRr,
      skin_temperature: prep.normalizedSkinTemp,
      systolic_bp: prep.normalizedSysBp,
    },
  });

  // Threshold checks (only evaluated if packet isn't MISSING)
  const anomalies: DetectedAnomaly[] = [];
  if (prep.dataStatus !== 'MISSING') {
    const hrT = byParam.get('heart_rate');
    const spo2T = byParam.get('spo2');
    const tempT = byParam.get('body_temperature');
    const rrT = byParam.get('respiratory_rate');
    const sysT = byParam.get('systolic_bp');
    const diaT = byParam.get('diastolic_bp');

    if (hrT) {
      const a = evaluateValue(prep.normalizedHeartRate, hrT);
      if (a) anomalies.push(a);
    }
    if (spo2T) {
      const a = evaluateValue(prep.normalizedSpo2, spo2T, `${prep.normalizedSpo2.toFixed(1)}%`);
      if (a) anomalies.push(a);
    }
    if (tempT) {
      const a = evaluateValue(
        prep.normalizedBodyTemp,
        tempT,
        `${prep.normalizedBodyTemp.toFixed(1)} °C`,
      );
      if (a) anomalies.push(a);
    }
    if (rrT) {
      const a = evaluateValue(prep.normalizedRr, rrT, `${prep.normalizedRr} breaths/min`);
      if (a) anomalies.push(a);
    }

    const sysAnomaly = sysT
      ? evaluateValue(
          prep.normalizedSysBp,
          sysT,
          `${prep.normalizedSysBp}/${prep.normalizedDiaBp} mmHg`,
        )
      : null;
    const diaAnomaly = diaT
      ? evaluateValue(
          prep.normalizedDiaBp,
          diaT,
          `${prep.normalizedSysBp}/${prep.normalizedDiaBp} mmHg`,
        )
      : null;
    if (sysAnomaly || diaAnomaly) {
      const chosen =
        sysAnomaly?.severity === 'critical'
          ? sysAnomaly
          : diaAnomaly?.severity === 'critical'
            ? diaAnomaly
            : sysAnomaly ?? diaAnomaly!;
      anomalies.push({
        parameterName: 'Blood Pressure',
        recordedValue: `${prep.normalizedSysBp}/${prep.normalizedDiaBp} mmHg`,
        thresholdNote: chosen.thresholdNote,
        severity: chosen.severity,
      });
    }
  }

  const latestSymptomSeverity =
    recentSymptomRows[0] &&
    Date.now() - new Date(recentSymptomRows[0].recordedAt).getTime() < 6 * 3600 * 1000
      ? recentSymptomRows[0].severity
      : null;

  const envPm25 = input.environmentalPm25 ?? recentEnvRows[0]?.pm25 ?? null;
  const envMq9 = input.environmentalMq9Ppm ?? recentEnvRows[0]?.mq9Ppm ?? null;

  // STAGE 04 & 05: Clinical Assessment (NEWS2 + Temporal + Multi-Vital + Context-Aware Decision Fusion)
  const decision = runClinicalDecisionFusion({
    vitals: {
      heartRate: prep.normalizedHeartRate,
      spo2: prep.normalizedSpo2,
      respiratoryRate: prep.normalizedRr,
      bodyTemperature: prep.normalizedBodyTemp,
      skinTemperature: prep.normalizedSkinTemp,
      systolicBp: prep.normalizedSysBp,
      diastolicBp: prep.normalizedDiaBp,
      recordedAt: observationTime,
    },
    dataStatus: prep.dataStatus,
    signalQualityScore: prep.signalQualityScore,
    artifactFlags: prep.artifactFlags,
    sleepContext: prep.sleepContext,
    baselineEval,
    history: chronologicalHistory,
    thresholdAnomalies: anomalies,
    environmentalPm25: envPm25,
    environmentalMq9Ppm: envMq9,
    recentSymptomSeverity: latestSymptomSeverity,
  });

  const overallStatus =
    decision.severity === 'critical'
      ? 'critical'
      : decision.severity === 'warning' || prep.dataStatus !== 'GOOD'
        ? 'warning'
        : 'normal';

  const patientHealthStatus =
    decision.alertCategory === 'SOS_URGENT' ||
    (decision.alertCategory === 'CLINICAL_REVIEW' && decision.severity === 'critical')
      ? 'critical'
      : decision.alertCategory !== 'NONE'
        ? 'attention'
        : 'normal';

  const [savedReading] = await db
    .insert(healthReadings)
    .values({
      patientId: input.patientId,
      deviceId: input.deviceId ?? null,
      heartRate: prep.normalizedHeartRate,
      spo2: prep.normalizedSpo2,
      bodyTemperature: prep.normalizedBodyTemp,
      skinTemperature: prep.normalizedSkinTemp,
      respiratoryRate: prep.normalizedRr,
      systolicBp: prep.normalizedSysBp,
      diastolicBp: prep.normalizedDiaBp,
      steps: input.steps,
      activityLevel: input.activityLevel,
      sleepContext: prep.sleepContext,
      contextTag: prep.contextTag,
      signalQualityScore: prep.signalQualityScore,
      madScore: prep.madScore,
      dataStatus: prep.dataStatus,
      sensorSource: input.sensorSource,
      clientObservationId: input.clientObservationId ?? null,
      news2Score: decision.news2.totalScore,
      temporalSlopeHr: decision.temporal.hrSlopePerMin,
      temporalSlopeRr: decision.temporal.rrSlopePerMin,
      environmentalPm25: envPm25,
      environmentalMq9Ppm: envMq9,
      isOfflineQueued: input.isOfflineQueued,
      syncedAt: input.isOfflineQueued ? new Date() : null,
      isSimulated: input.isSimulated,
      overallStatus,
      recordedAt: observationTime,
    })
    .returning();

  if (input.deviceId) {
    await db
      .update(wearableDevices)
      .set({
        lastSyncAt: new Date(),
        connectionStatus: input.isSimulated ? 'simulating' : 'connected',
        operatingMode: input.isSimulated ? 'simulation' : 'hardware',
        ...(decision.alertCategory === 'SOS_URGENT' ? { lastHapticAt: new Date() } : {}),
      })
      .where(eq(wearableDevices.id, input.deviceId));
  }

  await db
    .update(patients)
    .set({ healthStatus: patientHealthStatus })
    .where(eq(patients.id, input.patientId));

  // Find assigned doctor
  const assignmentRows = await db
    .select({
      doctorId: doctors.id,
      doctorUserId: doctors.userId,
      doctorName: users.fullName,
    })
    .from(doctorPatientAssignments)
    .innerJoin(doctors, eq(doctorPatientAssignments.doctorId, doctors.id))
    .innerJoin(users, eq(doctors.userId, users.id))
    .where(
      and(
        eq(doctorPatientAssignments.patientId, input.patientId),
        eq(doctorPatientAssignments.isActive, true),
      ),
    )
    .limit(1);

  const assignment = assignmentRows[0] ?? null;

  // STAGE 06: Create Context-Aware Explainable Alert if decision category != NONE
  const createdAlerts = [];
  if (decision.alertCategory !== 'NONE') {
    const primaryParam =
      anomalies[0]?.parameterName ??
      (prep.dataStatus !== 'GOOD' ? `Signal Quality (${prep.dataStatus})` : 'Multi-Vital Trend');
    const primaryVal =
      anomalies[0]?.recordedValue ??
      `HR ${prep.normalizedHeartRate} bpm · SpO2 ${prep.normalizedSpo2}% · RR ${prep.normalizedRr}/min`;

    const hrSnap = baselineEval.snapshots.heart_rate;
    const spo2Snap = baselineEval.snapshots.spo2;

    const [alert] = await db
      .insert(healthAlerts)
      .values({
        patientId: input.patientId,
        doctorId: assignment?.doctorId ?? null,
        readingId: savedReading.id,
        parameterName: primaryParam,
        recordedValue: primaryVal,
        thresholdNote: decision.explainableReason,
        severity: decision.severity === 'critical' ? 'critical' : 'warning',
        alertCategory: decision.alertCategory,
        status: 'open',
        acknowledgementStatus: 'unacknowledged',
        trustedBaselineSnapshot: `HR ${hrSnap.trustedMean} bpm · SpO2 ${spo2Snap.trustedMean}% (${baselineEval.anchorUsed})`,
        adaptiveBaselineSnapshot: `HR ${hrSnap.adaptiveMean} bpm · SpO2 ${spo2Snap.adaptiveMean}%`,
        trendSummary: `Pattern: ${decision.temporal.pattern} · HR Slope ${decision.temporal.hrSlopePerMin} bpm/min · NEWS2=${decision.news2.totalScore}`,
        contextSnapshot: `${prep.sleepContext} · ${input.activityLevel}${envPm25 ? ` · PM2.5 ${envPm25}` : ''}`,
        dataQuality: prep.dataStatus,
        evidenceJson: JSON.stringify(decision.evidence),
        suggestedAction: decision.suggestedAction,
        isSimulated: input.isSimulated,
      })
      .returning();

    createdAlerts.push(alert);

    if (decision.alertCategory === 'RECHECK') {
      await db.insert(recheckRequests).values({
        alertId: alert.id,
        patientId: input.patientId,
        doctorId: assignment?.doctorId ?? null,
        requestedReason: decision.explainableReason,
        status: 'pending',
      });
    }

    const demoTag = input.isSimulated ? ' [DEMO DATA]' : '';
    const [patientNotif] = await db
      .insert(notifications)
      .values({
        userId: patient.userId,
        title: `${decision.alertCategory.replace('_', ' ')}: ${decision.headline}${demoTag}`,
        message: `${decision.explainableReason} Suggested action: ${decision.suggestedAction}`,
        category: decision.alertCategory === 'RECHECK' ? 'recheck' : 'alert',
        severity: decision.severity === 'critical' ? 'critical' : 'warning',
        relatedAlertId: alert.id,
      })
      .returning();

    emitToUser(patient.userId, 'notification:new', patientNotif);

    if (assignment) {
      const [doctorNotif] = await db
        .insert(notifications)
        .values({
          userId: assignment.doctorUserId,
          title: `${decision.alertCategory.replace('_', ' ')}: ${patient.fullName}${demoTag}`,
          message: `${primaryParam} (${primaryVal}) · NEWS2=${decision.news2.totalScore} · Quality=${prep.dataStatus}`,
          category: 'alert',
          severity: decision.severity === 'critical' ? 'critical' : 'warning',
          relatedAlertId: alert.id,
        })
        .returning();

      emitToUser(assignment.doctorUserId, 'notification:new', doctorNotif);
    }

    const alertPayload = {
      ...alert,
      patientName: patient.fullName,
      doctorName: assignment?.doctorName ?? null,
    };
    emitToPatient(input.patientId, 'alert:new', alertPayload);
    if (assignment) {
      emitToDoctor(assignment.doctorId, 'alert:new', alertPayload);
    }
    emitToAdmins('alert:new', alertPayload);
  }

  if (patient.currentStatus !== patientHealthStatus && createdAlerts.length === 0) {
    const [statusNotif] = await db
      .insert(notifications)
      .values({
        userId: patient.userId,
        title: 'Vitals Returned Within Baseline Range',
        message: 'Your latest wearable telemetry aligns with your protected resting baseline.',
        category: 'alert',
        severity: 'info',
      })
      .returning();
    emitToUser(patient.userId, 'notification:new', statusNotif);
  }

  const readingPayload = {
    ...savedReading,
    patientName: patient.fullName,
    healthStatus: patientHealthStatus,
    decision: {
      alertCategory: decision.alertCategory,
      news2Score: decision.news2.totalScore,
      dataStatus: prep.dataStatus,
    },
  };

  emitToPatient(input.patientId, 'reading:new', readingPayload);
  if (assignment) {
    emitToDoctor(assignment.doctorId, 'reading:new', readingPayload);
  }
  emitToAdmins('reading:new', readingPayload);

  if (createdAlerts.length > 0) {
    await db.insert(activityLogs).values({
      actorUserId: patient.userId,
      actorRole: 'system',
      action: `decision_${decision.alertCategory.toLowerCase()}`,
      targetType: 'patient',
      targetId: String(input.patientId),
      details: `${decision.headline} (NEWS2=${decision.news2.totalScore}, Quality=${prep.dataStatus})${input.isSimulated ? ' [DEMO DATA]' : ''}`,
    });
  }

  return {
    reading: savedReading,
    alerts: createdAlerts,
    decision,
    baselineEval,
    preprocessing: prep,
    healthStatus: patientHealthStatus,
  };
}
