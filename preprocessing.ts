export type DataQualityStatus = 'GOOD' | 'NOISY' | 'MISSING' | 'STALE';
export type SleepAnchorContext = 'awake_rest' | 'sleep_rest' | 'active';

export interface HistoricalVitalPoint {
  heartRate: number;
  spo2: number;
  respiratoryRate: number | null;
  skinTemperature: number | null;
  bodyTemperature: number;
  recordedAt: Date | string;
}

export interface PreprocessingInput {
  heartRate: number | null | undefined;
  spo2: number | null | undefined;
  bodyTemperature: number | null | undefined;
  skinTemperature?: number | null;
  respiratoryRate?: number | null;
  systolicBp: number | null | undefined;
  diastolicBp: number | null | undefined;
  activityLevel: 'resting' | 'light' | 'moderate' | 'active';
  sleepContext?: 'awake_rest' | 'sleep_rest' | 'active';
  sensorSource?: string;
  recordedAt?: Date;
  isOfflineQueued?: boolean;
  isMissingPacket?: boolean;
  forceNoisy?: boolean;
  forceStale?: boolean;
  madNoiseThreshold?: number;
  staleMinutes?: number;
}

export interface PreprocessingResult {
  dataStatus: DataQualityStatus;
  signalQualityScore: number;
  madScore: number;
  medianHr: number;
  sleepContext: SleepAnchorContext;
  contextTag: string;
  normalizedHeartRate: number;
  normalizedSpo2: number;
  normalizedBodyTemp: number;
  normalizedSkinTemp: number;
  normalizedRr: number;
  normalizedSysBp: number;
  normalizedDiaBp: number;
  artifactFlags: string[];
}

export function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

export function computeMAD(values: number[]): { median: number; mad: number } {
  if (values.length === 0) return { median: 0, mad: 0 };
  const med = computeMedian(values);
  const absDevs = values.map((v) => Math.abs(v - med));
  const rawMad = computeMedian(absDevs);
  // Consistency constant 1.4826 for normal-equivalent scale
  return { median: med, mad: Number((rawMad * 1.4826).toFixed(2)) };
}

export function preprocessObservation(
  input: PreprocessingInput,
  recentHistory: HistoricalVitalPoint[],
): PreprocessingResult {
  const artifactFlags: string[] = [];
  const madThreshold = input.madNoiseThreshold ?? 4.5;
  const staleLimitMin = input.staleMinutes ?? 15;

  // Determine sleep/activity context
  let sleepContext: SleepAnchorContext = input.sleepContext ?? 'awake_rest';
  if (!input.sleepContext) {
    if (input.activityLevel === 'active' || input.activityLevel === 'moderate') {
      sleepContext = input.activityLevel === 'active' ? 'active' : 'awake_rest';
    } else {
      const hour = (input.recordedAt ?? new Date()).getHours();
      sleepContext =
        input.activityLevel === 'resting' && (hour >= 22 || hour < 6)
          ? 'sleep_rest'
          : 'awake_rest';
    }
  }

  const contextTag = `${sleepContext}:${input.activityLevel}:${input.sensorSource ?? 'simulated'}`;

  // 1. Missing Data Detection (never treat missing as normal)
  const hasNullCore =
    input.isMissingPacket ||
    input.heartRate === null ||
    input.heartRate === undefined ||
    input.spo2 === null ||
    input.spo2 === undefined ||
    input.heartRate <= 0 ||
    input.spo2 <= 0;

  if (hasNullCore) {
    artifactFlags.push('missing_sensor_packet');
    const last = recentHistory[recentHistory.length - 1];
    return {
      dataStatus: 'MISSING',
      signalQualityScore: 0.0,
      madScore: 0,
      medianHr: last?.heartRate ?? 0,
      sleepContext,
      contextTag,
      normalizedHeartRate: input.heartRate ?? 0,
      normalizedSpo2: input.spo2 ?? 0,
      normalizedBodyTemp: input.bodyTemperature ?? 0,
      normalizedSkinTemp: input.skinTemperature ?? input.bodyTemperature ?? 0,
      normalizedRr: input.respiratoryRate ?? 0,
      normalizedSysBp: input.systolicBp ?? 0,
      normalizedDiaBp: input.diastolicBp ?? 0,
      artifactFlags,
    };
  }

  const hr = input.heartRate!;
  const spo2 = Number(input.spo2!.toFixed(1));
  const bodyTemp = Number((input.bodyTemperature ?? 36.7).toFixed(1));
  const skinTemp = Number((input.skinTemperature ?? bodyTemp - 0.6).toFixed(1));
  const rr = Number((input.respiratoryRate ?? 16).toFixed(1));
  const sysBp = input.systolicBp ?? 118;
  const diaBp = input.diastolicBp ?? 76;

  // 2. Stale Data Detection (aged packet when live, or flatline sensor lock)
  let isStale = Boolean(input.forceStale);
  if (input.recordedAt && !input.isOfflineQueued) {
    const ageMinutes = (Date.now() - input.recordedAt.getTime()) / 60000;
    if (ageMinutes > staleLimitMin) {
      isStale = true;
      artifactFlags.push(`timestamp_lag_${Math.round(ageMinutes)}m`);
    }
  }
  if (recentHistory.length >= 4) {
    const last4 = recentHistory.slice(-4);
    const identicalFlatline = last4.every(
      (pt) => pt.heartRate === hr && pt.spo2 === spo2 && (pt.respiratoryRate ?? rr) === rr,
    );
    if (identicalFlatline) {
      isStale = true;
      artifactFlags.push('sensor_flatline_stale');
    }
  }

  // 3. Median + MAD Signal Quality & Motion Artifact Check
  const hrWindow = [...recentHistory.slice(-7).map((h) => h.heartRate), hr].filter((v) => v > 0);
  const { median: medianHr, mad: madScore } = computeMAD(hrWindow);

  let isNoisy = Boolean(input.forceNoisy);
  const lastValid = recentHistory.filter((h) => h.heartRate > 0).slice(-1)[0];
  if (lastValid && Math.abs(hr - lastValid.heartRate) > 42 && input.activityLevel !== 'active') {
    isNoisy = true;
    artifactFlags.push('abrupt_motion_spike');
  }
  if (madScore > madThreshold * 2.2) {
    isNoisy = true;
    artifactFlags.push(`high_mad_dispersion_${madScore}`);
  }
  if (hr < 30 || hr > 220 || spo2 < 65) {
    isNoisy = true;
    artifactFlags.push('implausible_ppg_artifact');
  }

  let dataStatus: DataQualityStatus = 'GOOD';
  let signalQualityScore = Math.max(0.15, Math.min(1.0, Number((1 - madScore / 22).toFixed(2))));

  if (isStale) {
    dataStatus = 'STALE';
    signalQualityScore = Math.min(signalQualityScore, 0.35);
  } else if (isNoisy) {
    dataStatus = 'NOISY';
    signalQualityScore = Math.min(signalQualityScore, 0.42);
  }

  return {
    dataStatus,
    signalQualityScore,
    madScore,
    medianHr: Number(medianHr.toFixed(1)),
    sleepContext,
    contextTag,
    normalizedHeartRate: hr,
    normalizedSpo2: spo2,
    normalizedBodyTemp: bodyTemp,
    normalizedSkinTemp: skinTemp,
    normalizedRr: rr,
    normalizedSysBp: sysBp,
    normalizedDiaBp: diaBp,
    artifactFlags,
  };
}
