import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { baselineEvents, engineParameters, patientBaselines } from '../db/schema.ts';
import type { DataQualityStatus, SleepAnchorContext } from './preprocessing.ts';

export type BaselineAnchor = 'awake_rest' | 'sleep_rest';
export type BaselineParam =
  | 'heart_rate'
  | 'spo2'
  | 'respiratory_rate'
  | 'skin_temperature'
  | 'systolic_bp';

const DEFAULT_ANCHOR_VALUES: Record<
  BaselineAnchor,
  Record<BaselineParam, { mean: number; mad: number; cusumH: number; maxDriftPct: number }>
> = {
  awake_rest: {
    heart_rate: { mean: 74, mad: 2.5, cusumH: 14, maxDriftPct: 8 },
    spo2: { mean: 98.0, mad: 0.6, cusumH: 4.5, maxDriftPct: 2.5 },
    respiratory_rate: { mean: 16, mad: 1.2, cusumH: 6, maxDriftPct: 12 },
    skin_temperature: { mean: 36.2, mad: 0.3, cusumH: 2.2, maxDriftPct: 3 },
    systolic_bp: { mean: 118, mad: 4.0, cusumH: 18, maxDriftPct: 8 },
  },
  sleep_rest: {
    heart_rate: { mean: 62, mad: 2.0, cusumH: 12, maxDriftPct: 8 },
    spo2: { mean: 97.4, mad: 0.6, cusumH: 4.5, maxDriftPct: 2.5 },
    respiratory_rate: { mean: 14, mad: 1.0, cusumH: 5, maxDriftPct: 12 },
    skin_temperature: { mean: 35.9, mad: 0.3, cusumH: 2.0, maxDriftPct: 3 },
    systolic_bp: { mean: 108, mad: 3.5, cusumH: 16, maxDriftPct: 8 },
  },
};

export interface EngineParameterConfig {
  ewmaAlpha: number;
  maxDriftPercent: number;
  cusumK: number;
  cusumH: number;
  madNoiseThreshold: number;
  staleMinutes: number;
}

export async function getEngineParameters(): Promise<EngineParameterConfig> {
  const rows = await db
    .select()
    .from(engineParameters)
    .where(eq(engineParameters.key, 'default'))
    .limit(1);

  if (rows[0]) {
    return {
      ewmaAlpha: rows[0].ewmaAlpha,
      maxDriftPercent: rows[0].maxDriftPercent,
      cusumK: rows[0].cusumK,
      cusumH: rows[0].cusumH,
      madNoiseThreshold: rows[0].madNoiseThreshold,
      staleMinutes: rows[0].staleMinutes,
    };
  }

  const [created] = await db
    .insert(engineParameters)
    .values({
      key: 'default',
      ewmaAlpha: 0.12,
      maxDriftPercent: 8.0,
      cusumK: 0.5,
      cusumH: 4.5,
      madNoiseThreshold: 4.0,
      staleMinutes: 15,
    })
    .onConflictDoNothing({ target: engineParameters.key })
    .returning();

  return (
    created ?? {
      ewmaAlpha: 0.12,
      maxDriftPercent: 8.0,
      cusumK: 0.5,
      cusumH: 4.5,
      madNoiseThreshold: 4.0,
      staleMinutes: 15,
    }
  );
}

export async function ensurePatientBaselines(
  patientId: number,
  seedHints?: Partial<Record<BaselineParam, number>>,
) {
  const existing = await db
    .select()
    .from(patientBaselines)
    .where(eq(patientBaselines.patientId, patientId));

  if (existing.length >= 10) return existing;

  const params = await getEngineParameters();
  const anchors: BaselineAnchor[] = ['awake_rest', 'sleep_rest'];
  const paramNames: BaselineParam[] = [
    'heart_rate',
    'spo2',
    'respiratory_rate',
    'skin_temperature',
    'systolic_bp',
  ];

  for (const anchor of anchors) {
    for (const pName of paramNames) {
      const hasRow = existing.some((r) => r.anchorType === anchor && r.parameterName === pName);
      if (hasRow) continue;

      const defaults = DEFAULT_ANCHOR_VALUES[anchor][pName];
      let baseMean = defaults.mean;
      if (seedHints?.[pName] !== undefined) {
        baseMean =
          anchor === 'sleep_rest' && pName === 'heart_rate'
            ? Math.max(52, seedHints[pName]! - 10)
            : anchor === 'sleep_rest' && pName === 'systolic_bp'
              ? Math.max(96, seedHints[pName]! - 8)
              : seedHints[pName]!;
      }

      await db
        .insert(patientBaselines)
        .values({
          patientId,
          anchorType: anchor,
          parameterName: pName,
          trustedMean: Number(baseMean.toFixed(2)),
          adaptiveMean: Number(baseMean.toFixed(2)),
          baselineMad: defaults.mad,
          ewmaValue: Number(baseMean.toFixed(2)),
          ewmaAlpha: params.ewmaAlpha,
          cusumPos: 0,
          cusumNeg: 0,
          cusumThreshold: defaults.cusumH,
          maxAdaptiveDrift: defaults.maxDriftPct,
          isFrozen: false,
          driftDetected: false,
          recoveryStatus: 'stable',
          checkpointMean: Number(baseMean.toFixed(2)),
          checkpointMad: defaults.mad,
        })
        .onConflictDoNothing();
    }
  }

  return db.select().from(patientBaselines).where(eq(patientBaselines.patientId, patientId));
}

export interface BaselineEvaluationResult {
  anchorUsed: BaselineAnchor;
  gatedOutReason: string | null;
  anyFrozen: boolean;
  anyDriftDetected: boolean;
  snapshots: Record<
    BaselineParam,
    {
      observed: number;
      trustedMean: number;
      adaptiveMean: number;
      baselineMad: number;
      deviationFromTrusted: number;
      zScore: number;
      isFrozen: boolean;
      driftDetected: boolean;
      recoveryStatus: string;
    }
  >;
}

export async function evaluateAndUpdateBaselines(params: {
  patientId: number;
  sleepContext: SleepAnchorContext;
  dataStatus: DataQualityStatus;
  observations: Record<BaselineParam, number>;
}): Promise<BaselineEvaluationResult> {
  const anchorUsed: BaselineAnchor = params.sleepContext === 'sleep_rest' ? 'sleep_rest' : 'awake_rest';
  const rows = await ensurePatientBaselines(params.patientId, params.observations);
  const cfg = await getEngineParameters();

  // Gate learning if reading is active exercise or poor signal quality
  let gatedOutReason: string | null = null;
  if (params.dataStatus !== 'GOOD') {
    gatedOutReason = `Signal quality ${params.dataStatus} — baseline adaptation blocked`;
  } else if (params.sleepContext === 'active') {
    gatedOutReason = 'Active physical exertion — resting baseline preserved';
  }

  const anchorRows = rows.filter((r) => r.anchorType === anchorUsed);
  const snapshots = {} as BaselineEvaluationResult['snapshots'];
  let anyFrozen = false;
  let anyDriftDetected = false;

  for (const row of anchorRows) {
    const pName = row.parameterName as BaselineParam;
    const obs = params.observations[pName];
    const madFloor = Math.max(0.4, row.baselineMad);
    const deviation = Number((obs - row.trustedMean).toFixed(2));
    const zScore = Number(((obs - row.trustedMean) / madFloor).toFixed(2));

    let nextAdaptive = row.adaptiveMean;
    let nextEwma = row.ewmaValue;
    let nextCusumPos = row.cusumPos;
    let nextCusumNeg = row.cusumNeg;
    let nextFrozen = row.isFrozen;
    let nextDrift = row.driftDetected;
    let nextRecovery = row.recoveryStatus;
    let frozenReason = row.frozenReason;
    let frozenAt = row.frozenAt;

    if (!gatedOutReason) {
      // Two-sided CUSUM normalized against trustedMean & baselineMad
      const slack = cfg.cusumK * madFloor;
      nextCusumPos = Math.max(0, Number((row.cusumPos + (obs - row.trustedMean) - slack).toFixed(2)));
      nextCusumNeg = Math.max(0, Number((row.cusumNeg + (row.trustedMean - obs) - slack).toFixed(2)));

      const driftLimitAbs = (row.trustedMean * row.maxAdaptiveDrift) / 100;
      const cusumTriggered =
        nextCusumPos >= row.cusumThreshold || nextCusumNeg >= row.cusumThreshold;

      if (cusumTriggered && !row.isFrozen) {
        nextFrozen = true;
        nextDrift = true;
        nextRecovery = 'frozen';
        frozenReason = `Two-sided CUSUM drift detected on ${pName} (+${nextCusumPos}/-${nextCusumNeg} >= ${row.cusumThreshold})`;
        frozenAt = new Date();

        await db.insert(baselineEvents).values({
          patientId: params.patientId,
          anchorType: anchorUsed,
          parameterName: pName,
          eventType: 'freeze',
          previousTrustedMean: row.trustedMean,
          newTrustedMean: row.trustedMean,
          previousAdaptiveMean: row.adaptiveMean,
          newAdaptiveMean: row.adaptiveMean,
          reason: frozenReason,
        });
      } else if (!row.isFrozen) {
        // Bounded EWMA update on accepted resting GOOD observation
        const rawEwma = cfg.ewmaAlpha * obs + (1 - cfg.ewmaAlpha) * row.ewmaValue;
        const lowerBound = row.trustedMean - driftLimitAbs;
        const upperBound = row.trustedMean + driftLimitAbs;
        nextEwma = Number(Math.max(lowerBound, Math.min(upperBound, rawEwma)).toFixed(2));
        nextAdaptive = nextEwma;

        if (Math.abs(nextAdaptive - row.trustedMean) >= driftLimitAbs * 0.9) {
          nextDrift = true;
        } else if (Math.abs(obs - row.trustedMean) <= madFloor * 1.5 && row.recoveryStatus === 'recovering') {
          nextRecovery = 'stable';
          nextDrift = false;
        }
      }

      await db
        .update(patientBaselines)
        .set({
          adaptiveMean: nextAdaptive,
          ewmaValue: nextEwma,
          ewmaAlpha: cfg.ewmaAlpha,
          cusumPos: nextCusumPos,
          cusumNeg: nextCusumNeg,
          isFrozen: nextFrozen,
          driftDetected: nextDrift,
          recoveryStatus: nextRecovery,
          frozenReason,
          frozenAt,
          updatedAt: new Date(),
        })
        .where(eq(patientBaselines.id, row.id));
    }

    if (nextFrozen) anyFrozen = true;
    if (nextDrift) anyDriftDetected = true;

    snapshots[pName] = {
      observed: obs,
      trustedMean: row.trustedMean,
      adaptiveMean: nextAdaptive,
      baselineMad: row.baselineMad,
      deviationFromTrusted: deviation,
      zScore,
      isFrozen: nextFrozen,
      driftDetected: nextDrift,
      recoveryStatus: nextRecovery,
    };
  }

  return {
    anchorUsed,
    gatedOutReason,
    anyFrozen,
    anyDriftDetected,
    snapshots,
  };
}

export async function createBaselineCheckpoint(
  patientId: number,
  anchorType: BaselineAnchor,
  actorUserId: number,
  reason: string,
) {
  const rows = await db
    .select()
    .from(patientBaselines)
    .where(and(eq(patientBaselines.patientId, patientId), eq(patientBaselines.anchorType, anchorType)));

  for (const row of rows) {
    await db
      .update(patientBaselines)
      .set({
        checkpointMean: row.trustedMean,
        checkpointMad: row.baselineMad,
        checkpointAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(patientBaselines.id, row.id));

    await db.insert(baselineEvents).values({
      patientId,
      anchorType,
      parameterName: row.parameterName,
      eventType: 'checkpoint',
      previousTrustedMean: row.trustedMean,
      newTrustedMean: row.trustedMean,
      previousAdaptiveMean: row.adaptiveMean,
      newAdaptiveMean: row.adaptiveMean,
      actorUserId,
      reason,
    });
  }
  return rows;
}

export async function rollbackBaselineToCheckpoint(
  patientId: number,
  anchorType: BaselineAnchor,
  actorUserId: number,
  reason: string,
) {
  const rows = await db
    .select()
    .from(patientBaselines)
    .where(and(eq(patientBaselines.patientId, patientId), eq(patientBaselines.anchorType, anchorType)));

  for (const row of rows) {
    await db
      .update(patientBaselines)
      .set({
        trustedMean: row.checkpointMean,
        adaptiveMean: row.checkpointMean,
        ewmaValue: row.checkpointMean,
        baselineMad: row.checkpointMad,
        cusumPos: 0,
        cusumNeg: 0,
        isFrozen: false,
        driftDetected: false,
        recoveryStatus: 'recovering',
        frozenReason: null,
        updatedAt: new Date(),
      })
      .where(eq(patientBaselines.id, row.id));

    await db.insert(baselineEvents).values({
      patientId,
      anchorType,
      parameterName: row.parameterName,
      eventType: 'rollback',
      previousTrustedMean: row.trustedMean,
      newTrustedMean: row.checkpointMean,
      previousAdaptiveMean: row.adaptiveMean,
      newAdaptiveMean: row.checkpointMean,
      actorUserId,
      reason,
    });
  }
}

export async function reopenBaselineAfterReview(
  patientId: number,
  anchorType: BaselineAnchor,
  actorUserId: number,
  reason: string,
  adoptAdaptiveAsTrusted = false,
) {
  const rows = await db
    .select()
    .from(patientBaselines)
    .where(and(eq(patientBaselines.patientId, patientId), eq(patientBaselines.anchorType, anchorType)));

  for (const row of rows) {
    const nextTrusted = adoptAdaptiveAsTrusted ? row.adaptiveMean : row.trustedMean;
    const nextAdaptive = adoptAdaptiveAsTrusted ? row.adaptiveMean : row.trustedMean;

    await db
      .update(patientBaselines)
      .set({
        trustedMean: nextTrusted,
        adaptiveMean: nextAdaptive,
        ewmaValue: nextAdaptive,
        cusumPos: 0,
        cusumNeg: 0,
        isFrozen: false,
        driftDetected: false,
        recoveryStatus: 'reopened',
        frozenReason: null,
        reopenedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(patientBaselines.id, row.id));

    await db.insert(baselineEvents).values({
      patientId,
      anchorType,
      parameterName: row.parameterName,
      eventType: 'reopened',
      previousTrustedMean: row.trustedMean,
      newTrustedMean: nextTrusted,
      previousAdaptiveMean: row.adaptiveMean,
      newAdaptiveMean: nextAdaptive,
      actorUserId,
      reason,
    });
  }
}

export async function getPatientBaselineState(patientId: number) {
  const [baselines, events] = await Promise.all([
    ensurePatientBaselines(patientId),
    db
      .select()
      .from(baselineEvents)
      .where(eq(baselineEvents.patientId, patientId))
      .orderBy(desc(baselineEvents.createdAt))
      .limit(40),
  ]);
  return { baselines, events };
}
