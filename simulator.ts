import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  activityLogs,
  environmentalExposures,
  healthReadings,
  wearableDevices,
} from '../db/schema.ts';
import { processAndStoreReading } from './alertEngine.ts';
import { emitToAdmins, emitToPatient } from './realtime.ts';

export type SimulationScenario =
  | 'circadian'
  | 'gradual_deterioration'
  | 'acute_spike'
  | 'noisy_artifact'
  | 'missing_stale'
  | 'env_mq9_spike'
  | 'exercise_normal'
  | 'sleep_rest';

interface ActiveSimulation {
  patientId: number;
  deviceId: number;
  scenario: SimulationScenario;
  tickCount: number;
  interval: NodeJS.Timeout;
  startedAt: string;
}

declare global {
  var _pulseCareSimulations: Map<number, ActiveSimulation> | undefined;
}

function getSimulations(): Map<number, ActiveSimulation> {
  if (!global._pulseCareSimulations) {
    global._pulseCareSimulations = new Map<number, ActiveSimulation>();
  }
  return global._pulseCareSimulations;
}

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export async function generateSimulatedTick(
  patientId: number,
  deviceId: number,
  forceMode: 'none' | 'warning' | 'critical' | SimulationScenario = 'none',
) {
  const sims = getSimulations();
  const activeSim = sims.get(patientId);
  const tickIndex = activeSim ? activeSim.tickCount++ : 1;

  const latestRows = await db
    .select()
    .from(healthReadings)
    .where(eq(healthReadings.patientId, patientId))
    .orderBy(desc(healthReadings.recordedAt))
    .limit(1);

  const prevSteps = latestRows[0]?.steps ?? 2400;
  let nextSteps = prevSteps + Math.floor(randomBetween(10, 42));

  const scenario: SimulationScenario | 'warning' | 'critical' =
    forceMode === 'none' ? activeSim?.scenario ?? 'circadian' : forceMode;

  let heartRate = Math.round(randomBetween(68, 84));
  let spo2 = Number(randomBetween(96.6, 99.1).toFixed(1));
  let bodyTemperature = Number(randomBetween(36.4, 37.0).toFixed(1));
  let skinTemperature = Number((bodyTemperature - 0.5).toFixed(1));
  let respiratoryRate = Math.round(randomBetween(14, 18));
  let systolicBp = Math.round(randomBetween(112, 124));
  let diastolicBp = Math.round(randomBetween(70, 80));
  let activityLevel: 'resting' | 'light' | 'moderate' | 'active' = 'moderate';
  let sleepContext: 'awake_rest' | 'sleep_rest' | 'active' = 'awake_rest';
  let isMissingPacket = false;
  let forceNoisy = false;
  let forceStale = false;
  let envPm25: number | null = null;
  let envMq9Ppm: number | null = null;

  if (scenario === 'circadian') {
    const wave = Math.sin(tickIndex * 0.45) * 6;
    const isSleepPhase = tickIndex % 12 >= 8;
    sleepContext = isSleepPhase ? 'sleep_rest' : 'awake_rest';
    activityLevel = isSleepPhase ? 'resting' : 'light';
    heartRate = Math.round((isSleepPhase ? 62 : 74) + wave + randomBetween(-2, 2));
    spo2 = Number((97.8 + (isSleepPhase ? -0.4 : 0.2) + randomBetween(-0.3, 0.3)).toFixed(1));
    respiratoryRate = Math.round((isSleepPhase ? 14 : 16) + randomBetween(-1, 1));
  } else if (scenario === 'sleep_rest') {
    sleepContext = 'sleep_rest';
    activityLevel = 'resting';
    nextSteps = prevSteps;
    heartRate = Math.round(randomBetween(58, 66));
    spo2 = Number(randomBetween(96.5, 98.2).toFixed(1));
    respiratoryRate = Math.round(randomBetween(13, 15));
    skinTemperature = Number(randomBetween(35.6, 36.1).toFixed(1));
    systolicBp = Math.round(randomBetween(104, 114));
    diastolicBp = Math.round(randomBetween(64, 72));
  } else if (scenario === 'exercise_normal') {
    sleepContext = 'active';
    activityLevel = 'active';
    nextSteps = prevSteps + Math.floor(randomBetween(110, 180));
    heartRate = Math.round(randomBetween(118, 134));
    respiratoryRate = Math.round(randomBetween(21, 24));
    spo2 = Number(randomBetween(96.8, 98.8).toFixed(1));
    systolicBp = Math.round(randomBetween(132, 142));
  } else if (scenario === 'gradual_deterioration') {
    const step = Math.min(12, Math.max(1, tickIndex % 13));
    sleepContext = 'awake_rest';
    activityLevel = 'resting';
    heartRate = Math.round(78 + step * 2.8);
    spo2 = Number(Math.max(89.5, 97.5 - step * 0.65).toFixed(1));
    respiratoryRate = Math.round(16 + step * 0.75);
    bodyTemperature = Number((36.8 + step * 0.14).toFixed(1));
    skinTemperature = Number((bodyTemperature - 0.4).toFixed(1));
    systolicBp = Math.round(118 - step * 1.1);
  } else if (scenario === 'warning') {
    sleepContext = 'awake_rest';
    activityLevel = 'resting';
    heartRate = Math.round(randomBetween(108, 118));
    spo2 = Number(randomBetween(92.0, 93.8).toFixed(1));
    respiratoryRate = Math.round(randomBetween(21, 23));
    bodyTemperature = Number(randomBetween(37.9, 38.4).toFixed(1));
  } else if (scenario === 'critical' || scenario === 'acute_spike') {
    sleepContext = 'awake_rest';
    activityLevel = 'resting';
    heartRate = Math.round(randomBetween(136, 148));
    spo2 = Number(randomBetween(86.5, 88.8).toFixed(1));
    respiratoryRate = Math.round(randomBetween(25, 28));
    bodyTemperature = Number(randomBetween(39.1, 39.7).toFixed(1));
    skinTemperature = Number((bodyTemperature - 0.3).toFixed(1));
    systolicBp = Math.round(randomBetween(162, 174));
    diastolicBp = Math.round(randomBetween(98, 108));
  } else if (scenario === 'noisy_artifact') {
    forceNoisy = true;
    heartRate = Math.round(randomBetween(155, 178));
    spo2 = Number(randomBetween(81.0, 84.5).toFixed(1));
    respiratoryRate = 28;
    activityLevel = 'resting';
    sleepContext = 'awake_rest';
  } else if (scenario === 'missing_stale') {
    if (tickIndex % 2 === 1) {
      isMissingPacket = true;
      heartRate = 0;
      spo2 = 0;
      respiratoryRate = 0;
      bodyTemperature = 0;
      systolicBp = 0;
      diastolicBp = 0;
    } else {
      forceStale = true;
      heartRate = latestRows[0]?.heartRate ?? 74;
      spo2 = latestRows[0]?.spo2 ?? 97.5;
    }
  } else if (scenario === 'env_mq9_spike') {
    envPm25 = Number(randomBetween(78, 132).toFixed(1));
    envMq9Ppm = Number(randomBetween(32, 58).toFixed(1));
    respiratoryRate = Math.round(randomBetween(21, 24));
    spo2 = Number(randomBetween(93.2, 94.8).toFixed(1));
    heartRate = Math.round(randomBetween(98, 112));
    sleepContext = 'awake_rest';
    activityLevel = 'resting';

    await db.insert(environmentalExposures).values({
      patientId,
      pm25: envPm25,
      pm10: Number((envPm25 * 1.45).toFixed(1)),
      mq9Ppm: envMq9Ppm,
      sensorStatus: 'simulated_mq9_pm',
      dataQuality: 'GOOD',
      isSimulated: true,
      correlatedVitalNote:
        'Contextual exposure spike recorded alongside mild respiratory/SpO2 shift (contextual only, not causal).',
      notes: 'Simulated MQ-9 gas & particulate elevation event',
    });
  }

  return processAndStoreReading({
    patientId,
    deviceId,
    heartRate,
    spo2,
    bodyTemperature,
    skinTemperature,
    respiratoryRate,
    systolicBp,
    diastolicBp,
    steps: nextSteps,
    activityLevel,
    sleepContext,
    sensorSource: 'simulated',
    isMissingPacket,
    forceNoisy,
    forceStale,
    environmentalPm25: envPm25,
    environmentalMq9Ppm: envMq9Ppm,
    isSimulated: true,
  });
}

export async function startSimulation(
  patientId: number,
  deviceId: number,
  actorUserId?: number,
  scenario: SimulationScenario = 'circadian',
) {
  const sims = getSimulations();
  const existing = sims.get(patientId);
  if (existing) {
    existing.scenario = scenario;
    return {
      active: true,
      patientId,
      deviceId: existing.deviceId,
      scenario: existing.scenario,
      startedAt: existing.startedAt,
    };
  }

  await db
    .update(wearableDevices)
    .set({
      connectionStatus: 'simulating',
      operatingMode: 'simulation',
      isSimulated: true,
      lastSyncAt: new Date(),
    })
    .where(eq(wearableDevices.id, deviceId));

  const startedAt = new Date().toISOString();
  const interval = setInterval(() => {
    generateSimulatedTick(patientId, deviceId, 'none').catch((err) => {
      console.error('Wearable simulator tick failed:', err);
    });
  }, 5000);

  sims.set(patientId, {
    patientId,
    deviceId,
    scenario,
    tickCount: 1,
    interval,
    startedAt,
  });

  // Immediate first tick
  await generateSimulatedTick(patientId, deviceId, scenario);

  emitToPatient(patientId, 'device:status', {
    deviceId,
    patientId,
    connectionStatus: 'simulating',
    operatingMode: 'simulation',
    scenario,
    isSimulated: true,
  });
  emitToAdmins('device:status', {
    deviceId,
    patientId,
    connectionStatus: 'simulating',
    operatingMode: 'simulation',
    scenario,
    isSimulated: true,
  });

  if (actorUserId) {
    await db.insert(activityLogs).values({
      actorUserId,
      actorRole: 'user',
      action: 'wearable_simulation_started',
      targetType: 'wearable_device',
      targetId: String(deviceId),
      details: `Started VitaGuard demo simulation (${scenario}) for patient #${patientId}`,
    });
  }

  return { active: true, patientId, deviceId, scenario, startedAt };
}

export async function stopSimulation(patientId: number, actorUserId?: number) {
  const sims = getSimulations();
  const existing = sims.get(patientId);
  if (existing) {
    clearInterval(existing.interval);
    sims.delete(patientId);

    await db
      .update(wearableDevices)
      .set({ connectionStatus: 'disconnected', operatingMode: 'disconnected' })
      .where(eq(wearableDevices.id, existing.deviceId));

    emitToPatient(patientId, 'device:status', {
      deviceId: existing.deviceId,
      patientId,
      connectionStatus: 'disconnected',
      operatingMode: 'disconnected',
      isSimulated: true,
    });
    emitToAdmins('device:status', {
      deviceId: existing.deviceId,
      patientId,
      connectionStatus: 'disconnected',
      operatingMode: 'disconnected',
      isSimulated: true,
    });

    if (actorUserId) {
      await db.insert(activityLogs).values({
        actorUserId,
        actorRole: 'user',
        action: 'wearable_simulation_stopped',
        targetType: 'wearable_device',
        targetId: String(existing.deviceId),
        details: `Stopped VitaGuard demo simulation for patient #${patientId}`,
      });
    }
  }
  return { active: false, patientId };
}

export function getSimulationStatus(patientId?: number) {
  const sims = getSimulations();
  if (patientId !== undefined) {
    const s = sims.get(patientId);
    return {
      active: Boolean(s),
      patientId,
      deviceId: s?.deviceId ?? null,
      scenario: s?.scenario ?? null,
      startedAt: s?.startedAt ?? null,
    };
  }
  return Array.from(sims.values()).map((s) => ({
    active: true,
    patientId: s.patientId,
    deviceId: s.deviceId,
    scenario: s.scenario,
    startedAt: s.startedAt,
  }));
}
