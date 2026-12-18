import { sql } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { healthAlerts, healthReadings, patientBaselines } from '../db/schema.ts';
import {
  runEngineeringTestSuite,
  runSixEngineComparison,
  type ResearchScenarioId,
} from '../services/researchEngine.ts';

const router = Router();

const scenarioSchema = z.enum([
  'circadian_stable',
  'gradual_deterioration',
  'exercise_then_rest_spike',
  'noisy_and_missing',
]);

router.get('/overview', async (_req, res) => {
  try {
    const suite = runEngineeringTestSuite();
    const defaultComparison = runSixEngineComparison('gradual_deterioration');

    // De-identified aggregate platform telemetry (strictly zero PII)
    const [qualityCounts, alertCatCounts, baselineHealth, avgNews2Rows] = await Promise.all([
      db
        .select({
          dataStatus: healthReadings.dataStatus,
          count: sql<number>`count(*)::int`,
        })
        .from(healthReadings)
        .groupBy(healthReadings.dataStatus),
      db
        .select({
          alertCategory: healthAlerts.alertCategory,
          count: sql<number>`count(*)::int`,
        })
        .from(healthAlerts)
        .groupBy(healthAlerts.alertCategory),
      db
        .select({
          totalRows: sql<number>`count(*)::int`,
          frozenCount: sql<number>`sum(case when ${patientBaselines.isFrozen} then 1 else 0 end)::int`,
          driftCount: sql<number>`sum(case when ${patientBaselines.driftDetected} then 1 else 0 end)::int`,
        })
        .from(patientBaselines),
      db
        .select({
          totalReadings: sql<number>`count(*)::int`,
          avgNews2: sql<number>`coalesce(round(avg(${healthReadings.news2Score})::numeric, 2), 0)::float`,
          offlineSyncedCount: sql<number>`sum(case when ${healthReadings.isOfflineQueued} then 1 else 0 end)::int`,
        })
        .from(healthReadings),
    ]);

    res.json({
      ...suite,
      defaultScenario: 'gradual_deterioration',
      defaultComparison,
      cohortTelemetrySummary: {
        totalReadings: avgNews2Rows[0]?.totalReadings ?? 0,
        averageNews2Score: avgNews2Rows[0]?.avgNews2 ?? 0,
        offlineSyncedReadings: avgNews2Rows[0]?.offlineSyncedCount ?? 0,
        qualityDistribution: qualityCounts,
        alertCategoryDistribution: alertCatCounts,
        baselineGovernance: {
          trackedAnchors: baselineHealth[0]?.totalRows ?? 0,
          currentlyFrozenAnchors: baselineHealth[0]?.frozenCount ?? 0,
          driftFlaggedAnchors: baselineHealth[0]?.driftCount ?? 0,
        },
      },
    });
  } catch (error) {
    console.error('Research overview failed:', error);
    res.status(500).json({ error: 'Unable to load research validation suite.' });
  }
});

router.get('/compare', (req, res) => {
  const raw = typeof req.query['scenario'] === 'string' ? req.query['scenario'] : 'gradual_deterioration';
  const parsed = scenarioSchema.safeParse(raw);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid research comparison scenario.' });
    return;
  }

  const comparison = runSixEngineComparison(parsed.data as ResearchScenarioId);
  res.json(comparison);
});

export default router;
