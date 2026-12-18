import type { BaselineEvaluationResult } from './baselineEngine.ts';
import type { DataQualityStatus, SleepAnchorContext } from './preprocessing.ts';

export type AlertDecisionCategory =
  | 'NONE'
  | 'MONITOR_WATCH'
  | 'RECHECK'
  | 'CLINICAL_REVIEW'
  | 'SOS_URGENT';

export interface TemporalPoint {
  heartRate: number;
  spo2: number;
  respiratoryRate: number | null;
  bodyTemperature: number;
  overallStatus: string;
  recordedAt: Date | string;
}

export interface News2Assessment {
  totalScore: number;
  riskBand: 'Low' | 'Low-Medium (Single Extreme)' | 'Medium' | 'High';
  components: {
    respiratoryRate: number;
    spo2: number;
    systolicBp: number;
    heartRate: number;
    temperature: number;
  };
  disclaimer: string;
}

export interface TemporalAnalysis {
  hrSlopePerMin: number;
  rrSlopePerMin: number;
  pattern: 'stable' | 'sudden_spike' | 'gradual_drift' | 'persistent_deviation' | 'artifact_jump';
  consecutiveAbnormalCount: number;
  deviationDurationMin: number;
  multiVitalCorrelations: string[];
}

export interface ClinicalDecisionResult {
  news2: News2Assessment;
  temporal: TemporalAnalysis;
  alertCategory: AlertDecisionCategory;
  severity: 'normal' | 'warning' | 'critical';
  headline: string;
  explainableReason: string;
  suggestedAction: string;
  independentSafetyTriggered: boolean;
  evidence: Record<string, unknown>;
}

export function computeNews2Reference(vitals: {
  respiratoryRate: number;
  spo2: number;
  systolicBp: number;
  heartRate: number;
  bodyTemperature: number;
}): News2Assessment {
  let rrPts = 0;
  if (vitals.respiratoryRate <= 8 || vitals.respiratoryRate >= 25) rrPts = 3;
  else if (vitals.respiratoryRate >= 21) rrPts = 2;
  else if (vitals.respiratoryRate <= 11) rrPts = 1;

  let spo2Pts = 0;
  if (vitals.spo2 <= 91) spo2Pts = 3;
  else if (vitals.spo2 <= 93) spo2Pts = 2;
  else if (vitals.spo2 <= 95) spo2Pts = 1;

  let bpPts = 0;
  if (vitals.systolicBp <= 90 || vitals.systolicBp >= 220) bpPts = 3;
  else if (vitals.systolicBp <= 100) bpPts = 2;
  else if (vitals.systolicBp <= 110) bpPts = 1;

  let hrPts = 0;
  if (vitals.heartRate <= 40 || vitals.heartRate >= 131) hrPts = 3;
  else if (vitals.heartRate >= 111) hrPts = 2;
  else if (vitals.heartRate <= 50 || vitals.heartRate >= 91) hrPts = 1;

  let tempPts = 0;
  if (vitals.bodyTemperature <= 35.0) tempPts = 3;
  else if (vitals.bodyTemperature >= 39.1) tempPts = 2;
  else if (vitals.bodyTemperature <= 36.0 || vitals.bodyTemperature >= 38.1) tempPts = 1;

  const totalScore = rrPts + spo2Pts + bpPts + hrPts + tempPts;
  const hasSingleExtreme = [rrPts, spo2Pts, bpPts, hrPts, tempPts].some((p) => p === 3);

  let riskBand: News2Assessment['riskBand'] = 'Low';
  if (totalScore >= 7) riskBand = 'High';
  else if (totalScore >= 5) riskBand = 'Medium';
  else if (hasSingleExtreme) riskBand = 'Low-Medium (Single Extreme)';

  return {
    totalScore,
    riskBand,
    components: {
      respiratoryRate: rrPts,
      spo2: spo2Pts,
      systolicBp: bpPts,
      heartRate: hrPts,
      temperature: tempPts,
    },
    disclaimer:
      'NEWS2 reference framework for clinical decision support only — not a medical diagnosis or substitute for clinician judgment.',
  };
}

export function analyzeTemporalAndMultiVital(params: {
  current: {
    heartRate: number;
    spo2: number;
    respiratoryRate: number;
    bodyTemperature: number;
    systolicBp: number;
    recordedAt: Date;
  };
  history: TemporalPoint[];
  sleepContext: SleepAnchorContext;
  environmentalPm25?: number | null;
  environmentalMq9Ppm?: number | null;
  recentSymptomSeverity?: string | null;
}): TemporalAnalysis {
  const validHist = params.history.filter((h) => h.heartRate > 0);
  let hrSlopePerMin = 0;
  let rrSlopePerMin = 0;

  if (validHist.length >= 1) {
    const prev = validHist[validHist.length - 1];
    const prevTime = new Date(prev.recordedAt).getTime();
    const dtMin = Math.max(0.5, (params.current.recordedAt.getTime() - prevTime) / 60000);
    hrSlopePerMin = Number(((params.current.heartRate - prev.heartRate) / dtMin).toFixed(2));
    rrSlopePerMin = Number(
      ((params.current.respiratoryRate - (prev.respiratoryRate ?? 16)) / dtMin).toFixed(2),
    );
  }

  let consecutiveAbnormalCount = 0;
  let earliestAbnormalMs = params.current.recordedAt.getTime();
  for (let i = validHist.length - 1; i >= 0; i--) {
    if (validHist[i].overallStatus !== 'normal') {
      consecutiveAbnormalCount++;
      earliestAbnormalMs = new Date(validHist[i].recordedAt).getTime();
    } else {
      break;
    }
  }

  const deviationDurationMin =
    consecutiveAbnormalCount > 0
      ? Number(((params.current.recordedAt.getTime() - earliestAbnormalMs) / 60000).toFixed(1))
      : 0;

  const multiVitalCorrelations: string[] = [];
  if (params.current.heartRate >= 100 && params.current.spo2 <= 94) {
    multiVitalCorrelations.push('Tachycardia paired with reduced SpO2');
  }
  if (params.current.respiratoryRate >= 21 && params.current.spo2 <= 94) {
    multiVitalCorrelations.push('Elevated respiratory rate with hypoxemic trend');
  }
  if (params.current.bodyTemperature >= 37.9 && params.current.heartRate >= 98) {
    multiVitalCorrelations.push('Febrile temperature rise with autonomic HR elevation');
  }
  if (
    (params.environmentalPm25 && params.environmentalPm25 >= 55) ||
    (params.environmentalMq9Ppm && params.environmentalMq9Ppm >= 25)
  ) {
    if (params.current.respiratoryRate >= 20 || params.current.spo2 <= 95) {
      multiVitalCorrelations.push(
        'Respiratory/SpO2 shift co-occurring with elevated environmental exposure (contextual correlation only, not causal)',
      );
    }
  }
  if (params.recentSymptomSeverity === 'moderate' || params.recentSymptomSeverity === 'severe') {
    multiVitalCorrelations.push(`Patient-reported ${params.recentSymptomSeverity} symptoms present`);
  }

  let pattern: TemporalAnalysis['pattern'] = 'stable';
  if (Math.abs(hrSlopePerMin) >= 4.0 && params.sleepContext !== 'active') {
    pattern = 'sudden_spike';
  } else if (consecutiveAbnormalCount >= 3) {
    pattern = 'persistent_deviation';
  } else if (Math.abs(hrSlopePerMin) >= 0.8 && Math.abs(hrSlopePerMin) < 4.0) {
    pattern = 'gradual_drift';
  }

  return {
    hrSlopePerMin,
    rrSlopePerMin,
    pattern,
    consecutiveAbnormalCount,
    deviationDurationMin,
    multiVitalCorrelations,
  };
}

export function runClinicalDecisionFusion(params: {
  vitals: {
    heartRate: number;
    spo2: number;
    respiratoryRate: number;
    bodyTemperature: number;
    skinTemperature: number;
    systolicBp: number;
    diastolicBp: number;
    recordedAt: Date;
  };
  dataStatus: DataQualityStatus;
  signalQualityScore: number;
  artifactFlags: string[];
  sleepContext: SleepAnchorContext;
  baselineEval: BaselineEvaluationResult;
  history: TemporalPoint[];
  thresholdAnomalies: Array<{ parameterName: string; recordedValue: string; severity: 'warning' | 'critical' }>;
  environmentalPm25?: number | null;
  environmentalMq9Ppm?: number | null;
  recentSymptomSeverity?: string | null;
}): ClinicalDecisionResult {
  const news2 = computeNews2Reference(params.vitals);
  const temporal = analyzeTemporalAndMultiVital({
    current: params.vitals,
    history: params.history,
    sleepContext: params.sleepContext,
    environmentalPm25: params.environmentalPm25,
    environmentalMq9Ppm: params.environmentalMq9Ppm,
    recentSymptomSeverity: params.recentSymptomSeverity,
  });

  // 1. Missing / Noisy / Stale Data Handling
  if (params.dataStatus === 'MISSING') {
    return {
      news2,
      temporal,
      alertCategory: 'RECHECK',
      severity: 'warning',
      headline: 'Missing Sensor Observation — Recheck Required',
      explainableReason:
        'Wearable sensor packet arrived incomplete or disconnected. Missing readings are never treated as normal baseline values.',
      suggestedAction: 'Verify wearable strap contact and submit a manual or device recheck.',
      independentSafetyTriggered: false,
      evidence: {
        dataStatus: params.dataStatus,
        artifactFlags: params.artifactFlags,
        anchorUsed: params.baselineEval.anchorUsed,
      },
    };
  }

  if (params.dataStatus === 'NOISY' || params.dataStatus === 'STALE') {
    return {
      news2,
      temporal: { ...temporal, pattern: 'artifact_jump' },
      alertCategory: 'RECHECK',
      severity: 'warning',
      headline: `${params.dataStatus} Signal Quality — Recheck Recommended`,
      explainableReason: `Signal quality check flagged ${params.dataStatus} (${params.artifactFlags.join(', ') || 'elevated MAD dispersion'}). Baseline learning was paused to protect trusted references.`,
      suggestedAction: 'Ask patient to rest for 60 seconds and repeat wearable measurement.',
      independentSafetyTriggered: false,
      evidence: {
        dataStatus: params.dataStatus,
        signalQualityScore: params.signalQualityScore,
        artifactFlags: params.artifactFlags,
        baselineGated: params.baselineEval.gatedOutReason,
      },
    };
  }

  // 2. Independent Safety Checks (bypass adaptive smoothing for acute danger)
  const independentSafetyTriggered =
    params.vitals.spo2 <= 89 ||
    (params.vitals.heartRate >= 136 && params.sleepContext !== 'active') ||
    params.vitals.heartRate <= 42 ||
    params.vitals.systolicBp <= 82 ||
    params.vitals.systolicBp >= 180 ||
    params.vitals.bodyTemperature >= 39.2 ||
    news2.totalScore >= 7;

  const hrSnap = params.baselineEval.snapshots.heart_rate;
  const spo2Snap = params.baselineEval.snapshots.spo2;
  const rrSnap = params.baselineEval.snapshots.respiratory_rate;

  const hasCriticalThreshold = params.thresholdAnomalies.some((a) => a.severity === 'critical');
  const hasWarningThreshold = params.thresholdAnomalies.some((a) => a.severity === 'warning');

  let alertCategory: AlertDecisionCategory = 'NONE';
  let severity: 'normal' | 'warning' | 'critical' = 'normal';
  let headline = 'Vitals Aligned with Protected Baseline';
  let explainableReason = `All monitored vitals remain within expected ${params.baselineEval.anchorUsed.replace('_', ' ')} anchor range (NEWS2 reference score: ${news2.totalScore}).`;
  let suggestedAction = 'Continue routine wearable monitoring.';

  if (
    independentSafetyTriggered ||
    (hasCriticalThreshold && params.recentSymptomSeverity === 'severe')
  ) {
    alertCategory = 'SOS_URGENT';
    severity = 'critical';
    headline = 'Urgent Clinical Safety Threshold Exceeded';
    explainableReason = `Independent safety check triggered (NEWS2=${news2.totalScore} [${news2.riskBand}], SpO2=${params.vitals.spo2}%, HR=${params.vitals.heartRate} bpm vs trusted ${hrSnap.trustedMean} bpm). ${temporal.multiVitalCorrelations.join('; ')}`;
    suggestedAction =
      'Immediate clinician outreach and emergency verification recommended. Trigger patient haptic/SOS check.';
  } else if (
    news2.totalScore >= 5 ||
    hasCriticalThreshold ||
    params.baselineEval.anyFrozen ||
    (temporal.consecutiveAbnormalCount >= 2 && temporal.multiVitalCorrelations.length >= 1)
  ) {
    alertCategory = 'CLINICAL_REVIEW';
    severity = hasCriticalThreshold || news2.totalScore >= 5 ? 'critical' : 'warning';
    headline = 'Prioritized Clinical Review Recommended';
    explainableReason = `Persistent or multi-vital shift detected: HR ${params.vitals.heartRate} bpm (trusted ${hrSnap.trustedMean}, adaptive ${hrSnap.adaptiveMean}), SpO2 ${params.vitals.spo2}% (trusted ${spo2Snap.trustedMean}%), RR ${params.vitals.respiratoryRate}/min (trusted ${rrSnap.trustedMean}), NEWS2=${news2.totalScore}. ${params.baselineEval.anyFrozen ? 'Baseline frozen by two-sided CUSUM drift protection.' : ''}`;
    suggestedAction =
      'Review multi-vital trends, baseline displacement, and symptom check-ins; request recheck or contact patient.';
  } else if (
    temporal.pattern === 'sudden_spike' ||
    (params.sleepContext === 'active' && hasWarningThreshold)
  ) {
    alertCategory = 'RECHECK';
    severity = 'warning';
    headline =
      params.sleepContext === 'active'
        ? 'Exertion-Context Elevation — Post-Rest Recheck'
        : 'Rapid Temporal Change — Recheck Recommended';
    explainableReason =
      params.sleepContext === 'active'
        ? `Elevated HR (${params.vitals.heartRate} bpm) observed during active movement; resting baseline remains protected.`
        : `Rapid rate of change observed (${temporal.hrSlopePerMin} BPM/min) relative to ${params.baselineEval.anchorUsed} anchor.`;
    suggestedAction = 'Rest quietly for 3 minutes and submit a follow-up reading.';
  } else if (hasWarningThreshold || params.baselineEval.anyDriftDetected || news2.totalScore >= 3) {
    alertCategory = 'MONITOR_WATCH';
    severity = 'warning';
    headline = 'Monitor / Watch — Mild Deviation from Baseline';
    explainableReason = `Mild deviation noted (NEWS2=${news2.totalScore}, HR ${params.vitals.heartRate} vs trusted ${hrSnap.trustedMean} bpm, pattern: ${temporal.pattern}).`;
    suggestedAction = 'Continue passive monitoring and observe next 2–3 readings for persistence.';
  }

  return {
    news2,
    temporal,
    alertCategory,
    severity,
    headline,
    explainableReason,
    suggestedAction,
    independentSafetyTriggered,
    evidence: {
      anchorUsed: params.baselineEval.anchorUsed,
      sleepContext: params.sleepContext,
      dataStatus: params.dataStatus,
      signalQualityScore: params.signalQualityScore,
      news2,
      temporal,
      baselineSnapshots: params.baselineEval.snapshots,
      baselineFrozen: params.baselineEval.anyFrozen,
      driftDetected: params.baselineEval.anyDriftDetected,
      multiVitalCorrelations: temporal.multiVitalCorrelations,
      environmentalContext: {
        pm25: params.environmentalPm25 ?? null,
        mq9Ppm: params.environmentalMq9Ppm ?? null,
      },
    },
  };
}
