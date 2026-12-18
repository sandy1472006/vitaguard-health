import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  FlaskConical,
  HeartPulse,
  ShieldCheck,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

type ScenarioId =
  | 'circadian_stable'
  | 'gradual_deterioration'
  | 'exercise_then_rest_spike'
  | 'noisy_and_missing';

interface ComparisonMetric {
  engineName: string;
  leadTimeTicks: number | null;
  falseAlerts: number;
  missedEvents: number;
  maxBaselineDisplacementBpm: number;
  recheckFrequency: number;
  freezeCount: number;
  recoveryTicks: number | null;
  alertsEmitted: number;
}

interface TracePoint {
  tick: number;
  minute: number;
  phaseLabel: string;
  hr: number;
  spo2: number;
  unrestrictedEwmaHr: number;
  protectedTrustedHr: number;
  protectedAdaptiveHr: number;
  news2: number;
}

interface EngineeringTest {
  testId: string;
  title: string;
  status: 'PASSED' | 'PLANNED';
  category: 'executed_synthetic' | 'planned_protocol';
  summary: string;
  observedMetrics: Record<string, string | number | boolean>;
}

interface ResearchOverview {
  executedTests: EngineeringTest[];
  plannedValidation: {
    title: string;
    formula: string;
    totalWindows: number;
    status: string;
    scopeNote: string;
    cohortBreakdown: Array<{ label: string; detail: string }>;
  };
  sensorAccuracyPlan: Array<{
    sensor: string;
    metric: string;
    protocol: string;
    status: string;
  }>;
  defaultComparison: {
    scenario: ScenarioId;
    streamLength: number;
    firstGroundTruthTick: number | null;
    comparison: ComparisonMetric[];
    trace: TracePoint[];
  };
  cohortTelemetrySummary: {
    totalReadings: number;
    averageNews2Score: number;
    offlineSyncedReadings: number;
    qualityDistribution: Array<{ dataStatus: string; count: number }>;
    alertCategoryDistribution: Array<{ alertCategory: string; count: number }>;
    baselineGovernance: {
      trackedAnchors: number;
      currentlyFrozenAnchors: number;
      driftFlaggedAnchors: number;
    };
  };
}

const SCENARIOS: Array<{ id: ScenarioId; label: string; desc: string }> = [
  {
    id: 'gradual_deterioration',
    label: 'Gradual Deterioration',
    desc: 'Tests whether unrestricted EWMA gets poisoned by slow clinical worsening while Protected CUSUM freezes drift.',
  },
  {
    id: 'circadian_stable',
    label: 'Circadian Stable Control',
    desc: '48-tick awake_rest / sleep_rest transition with ±6 BPM circadian shift & 2 BPM Gaussian noise.',
  },
  {
    id: 'exercise_then_rest_spike',
    label: 'Exercise + Resting Spike',
    desc: 'Verifies active exercise tachycardia is gated from resting baselines while post-rest deterioration triggers review.',
  },
  {
    id: 'noisy_and_missing',
    label: 'Noisy & Missing Packets',
    desc: 'Injects MAD motion spikes & missing telemetry frames, routing artifacts to calm RECHECK.',
  },
];

export default function ResearchDashboard() {
  const [overview, setOverview] = useState<ResearchOverview | null>(null);
  const [scenario, setScenario] = useState<ScenarioId>('gradual_deterioration');
  const [comparison, setComparison] = useState<ResearchOverview['defaultComparison'] | null>(null);
  const [loading, setLoading] = useState(true);

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/research/overview');
      if (res.ok) {
        const json = (await res.json()) as ResearchOverview;
        setOverview(json);
        setComparison(json.defaultComparison);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const loadScenario = useCallback(async (sc: ScenarioId) => {
    setScenario(sc);
    const res = await fetch(`/api/research/compare?scenario=${encodeURIComponent(sc)}`);
    if (res.ok) {
      const json = (await res.json()) as ResearchOverview['defaultComparison'];
      setComparison(json);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#343A40]">
      <header className="sticky top-0 z-40 bg-[#FAF9F6]/90 backdrop-blur-md border-b border-[#E8E4DC]">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <Link to="/" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
              <span className="w-9 h-9 rounded-xl bg-[#C9DFF0] text-[#1D425C] flex items-center justify-center">
                <FlaskConical className="w-5 h-5" />
              </span>
              <span className="font-display font-bold text-lg tracking-tight text-[#343A40]">
                VitaGuard Research Validation
              </span>
            </Link>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/portals"
              className="px-4 py-2 rounded-xl bg-[#D9D0F0] text-[#332757] text-xs font-semibold hover:bg-[#CBC0EA] whitespace-nowrap"
            >
              Open Portals
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#495057] hover:text-[#343A40] whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Home</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Summary Banner */}
        <section className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5 max-w-3xl">
              <p className="text-xs font-semibold text-[#1D425C]">
                Engineering Verification &amp; Protocol Separation
              </p>
              <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-[#343A40]">
                Dual-Anchor Protected Baseline &amp; 6-Engine Benchmark
              </h1>
              <p className="text-sm text-[#5B636B] leading-relaxed">
                All quantitative charts and engine comparison rows below execute live against deterministic synthetic streams. Prospective 806,400-window cohort evaluation and physical sensor bench testing are explicitly separated as planned protocols.
              </p>
            </div>
            {overview && (
              <div className="grid grid-cols-3 gap-3 shrink-0">
                <div className="rounded-xl bg-[#FAF9F6] border border-[#E8E4DC] px-4 py-3">
                  <p className="text-[11px] text-[#6C757D]">Live Telemetry</p>
                  <p className="font-mono font-bold text-xl tabular-nums text-[#343A40]">
                    {overview.cohortTelemetrySummary.totalReadings}
                  </p>
                </div>
                <div className="rounded-xl bg-[#DCEDE2]/60 border border-[#C3DBC9] px-4 py-3">
                  <p className="text-[11px] text-[#24432F]">Avg NEWS2</p>
                  <p className="font-mono font-bold text-xl tabular-nums text-[#24432F]">
                    {overview.cohortTelemetrySummary.averageNews2Score}
                  </p>
                </div>
                <div className="rounded-xl bg-[#D9D0F0]/55 border border-[#C9BEE8] px-4 py-3">
                  <p className="text-[11px] text-[#332757]">Offline Synced</p>
                  <p className="font-mono font-bold text-xl tabular-nums text-[#332757]">
                    {overview.cohortTelemetrySummary.offlineSyncedReadings}
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>

        {loading || !overview || !comparison ? (
          <div className="h-64 rounded-[20px] bg-white border border-[#E8E4DC] animate-pulse" />
        ) : (
          <>
            {/* Interactive 4-Scenario Selector & Trace Charts */}
            <section className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-6">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display font-bold text-lg text-[#343A40]">
                    Synthetic Scenario Ablation Explorer
                  </h2>
                  <p className="text-xs text-[#6C757D]">
                    {SCENARIOS.find((s) => s.id === scenario)?.desc}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {SCENARIOS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => loadScenario(s.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        scenario === s.id
                          ? 'bg-[#C9DFF0] text-[#1D425C]'
                          : 'bg-[#FAF9F6] border border-[#E8E4DC] text-[#495057] hover:bg-[#F1EFE8]'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8 rounded-2xl bg-[#FAF9F6] border border-[#ECE8DF] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-semibold text-sm text-[#343A40]">
                      Observed HR vs Unrestricted EWMA vs Protected Trusted &amp; Adaptive Baselines
                    </h3>
                    <span className="text-xs text-[#6C757D] font-mono tabular-nums">
                      48 × 5-min ticks
                    </span>
                  </div>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={comparison.trace.filter((t) => t.hr > 0)}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E8E4DC" />
                        <XAxis dataKey="minute" tick={{ fontSize: 11 }} unit="m" />
                        <YAxis domain={[50, 175]} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Legend />
                        <Line
                          type="monotone"
                          dataKey="hr"
                          name="Observed HR (BPM)"
                          stroke="#C87E62"
                          strokeWidth={2}
                          dot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="unrestrictedEwmaHr"
                          name="Unrestricted EWMA (Poisoned)"
                          stroke="#B89230"
                          strokeDasharray="4 4"
                          strokeWidth={2}
                          dot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="protectedTrustedHr"
                          name="Protected Trusted Anchor"
                          stroke="#254A33"
                          strokeWidth={2.5}
                          dot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="protectedAdaptiveHr"
                          name="Protected Bounded Adaptive"
                          stroke="#4D89B5"
                          strokeWidth={2}
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-4 rounded-2xl bg-[#FAF9F6] border border-[#ECE8DF] p-5 space-y-3">
                  <h3 className="font-display font-semibold text-sm text-[#343A40]">
                    NEWS2 Reference Score Trajectory
                  </h3>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={comparison.trace}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E8E4DC" />
                        <XAxis dataKey="tick" tick={{ fontSize: 10 }} />
                        <YAxis domain={[0, 12]} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="news2" name="NEWS2 Score" fill="#7E6BA8" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* 6-Engine Comparison Table */}
              <div className="space-y-3">
                <h3 className="font-display font-semibold text-base text-[#343A40]">
                  Six-Engine Comparative Metrics (Synthetic Stream)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-[#E8E4DC] text-xs text-[#6C757D]">
                        <th className="py-2.5 pr-4 font-medium">Engine Strategy</th>
                        <th className="py-2.5 px-3 font-medium text-right">Lead Time (ticks)</th>
                        <th className="py-2.5 px-3 font-medium text-right">False Alerts</th>
                        <th className="py-2.5 px-3 font-medium text-right">Missed Events</th>
                        <th className="py-2.5 px-3 font-medium text-right">Max Baseline Drift</th>
                        <th className="py-2.5 px-3 font-medium text-right">Rechecks</th>
                        <th className="py-2.5 px-3 font-medium text-right">CUSUM Freezes</th>
                        <th className="py-2.5 pl-3 font-medium text-right">Alerts Emitted</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0ECE3]">
                      {comparison.comparison.map((row) => {
                        const isVitaGuard = row.engineName === 'Context-Aware Dual-Anchor';
                        return (
                          <tr
                            key={row.engineName}
                            className={isVitaGuard ? 'bg-[#DCEDE2]/45 font-semibold' : 'hover:bg-[#FAF9F6]'}
                          >
                            <td className="py-3 pr-4 text-[#343A40]">{row.engineName}</td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              {row.leadTimeTicks !== null ? row.leadTimeTicks : '—'}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              {row.falseAlerts}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              {row.missedEvents}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              {row.maxBaselineDisplacementBpm} bpm
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              {row.recheckFrequency}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              {row.freezeCount}
                            </td>
                            <td className="py-3 pl-3 text-right font-mono tabular-nums">
                              {row.alertsEmitted}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* Executed Engineering Tests vs Planned Protocol */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="w-5 h-5 text-[#254A33]" />
                  <h2 className="font-display font-bold text-lg text-[#343A40]">
                    Executed Synthetic Engineering Suite vs Planned Stress Protocol
                  </h2>
                </div>
                <div className="space-y-3">
                  {overview.executedTests.map((t) => (
                    <div
                      key={t.testId}
                      className="rounded-xl border border-[#ECE8DF] bg-[#FAF9F6] p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-[#343A40]">
                          <span className="font-mono text-xs text-[#6C757D] mr-2">{t.testId}</span>
                          {t.title}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-semibold ${
                            t.status === 'PASSED'
                              ? 'bg-[#DCEDE2] text-[#254A33]'
                              : 'bg-[#F6E5AE] text-[#5A440A]'
                          }`}
                        >
                          {t.status === 'PASSED' && <CheckCircle2 className="w-3.5 h-3.5" />}
                          <span>
                            {t.status === 'PASSED' ? 'PASSED (Synthetic)' : 'PLANNED PROTOCOL'}
                          </span>
                        </span>
                      </div>
                      <p className="text-xs text-[#5B636B]">{t.summary}</p>
                      <div className="flex flex-wrap gap-x-5 gap-y-1 pt-1 text-xs font-mono text-[#343A40] tabular-nums">
                        {Object.entries(t.observedMetrics).map(([k, v]) => (
                          <span key={k}>
                            <span className="text-[#6C757D]">{k}:</span> {String(v)}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Planned 806,400-Window Cohort Validation & Sensor Accuracy Plan */}
              <div className="lg:col-span-5 space-y-6">
                <div className="rounded-[20px] bg-[#D9D0F0]/35 border border-[#C9BEE8] p-6 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#332757]">
                        {overview.plannedValidation.status}
                      </p>
                      <h2 className="font-display font-bold text-lg text-[#343A40] mt-1">
                        {overview.plannedValidation.title}
                      </h2>
                    </div>
                    <ShieldCheck className="w-5 h-5 text-[#332757] shrink-0" />
                  </div>
                  <p className="font-mono text-xs bg-white/80 rounded-xl px-3.5 py-2.5 text-[#332757] border border-[#D4CCE8]">
                    {overview.plannedValidation.formula}
                  </p>
                  <p className="text-xs text-[#4B455C] leading-relaxed">
                    {overview.plannedValidation.scopeNote}
                  </p>
                  <div className="space-y-2">
                    {overview.plannedValidation.cohortBreakdown.map((c) => (
                      <div key={c.label} className="rounded-xl bg-white/75 p-3 text-xs">
                        <span className="font-semibold text-[#343A40]">{c.label}: </span>
                        <span className="text-[#5B636B]">{c.detail}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-4">
                  <div className="flex items-center gap-2">
                    <Cpu className="w-5 h-5 text-[#1D425C]" />
                    <h2 className="font-display font-bold text-base text-[#343A40]">
                      Hardware Sensor Bench Evaluation Plan
                    </h2>
                  </div>
                  <div className="space-y-3">
                    {overview.sensorAccuracyPlan.map((s) => (
                      <div key={s.sensor} className="rounded-xl bg-[#FAF9F6] border border-[#ECE8DF] p-3.5 space-y-1">
                        <p className="font-semibold text-xs text-[#343A40]">{s.sensor}</p>
                        <p className="text-xs text-[#5B636B]">{s.metric}</p>
                        <p className="text-[11px] text-[#6C757D]">
                          Protocol: {s.protocol} · <strong>{s.status}</strong>
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live Anonymized Telemetry Snapshot */}
                <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-6 space-y-3">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[#254A33]" />
                    <h3 className="font-display font-semibold text-sm text-[#343A40]">
                      De-Identified Platform Telemetry Summary
                    </h3>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-[#FAF9F6] p-3">
                      <span className="text-[#6C757D]">Tracked Baseline Anchors</span>
                      <p className="font-mono font-bold text-lg tabular-nums">
                        {overview.cohortTelemetrySummary.baselineGovernance.trackedAnchors}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#FAF9F6] p-3">
                      <span className="text-[#6C757D]">Frozen Anchors (CUSUM)</span>
                      <p className="font-mono font-bold text-lg tabular-nums">
                        {overview.cohortTelemetrySummary.baselineGovernance.currentlyFrozenAnchors}
                      </p>
                    </div>
                  </div>
                  <div className="text-xs text-[#6C757D] space-y-1">
                    <p>
                      Quality Counts:{' '}
                      {overview.cohortTelemetrySummary.qualityDistribution
                        .map((q) => `${q.dataStatus}=${q.count}`)
                        .join(' · ') || 'None'}
                    </p>
                    <p>
                      Alert Categories:{' '}
                      {overview.cohortTelemetrySummary.alertCategoryDistribution
                        .map((a) => `${a.alertCategory}=${a.count}`)
                        .join(' · ') || 'None'}
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        <footer className="rounded-[18px] bg-[#F5D5C5]/45 border border-[#EBC3AF] px-4 py-3 text-xs text-[#4F2D1D] flex items-center gap-2.5">
          <HeartPulse className="w-4 h-4 shrink-0" />
          <span>
            Synthetic engineering test results reflect deterministic simulations only. No retrospective or prospective hospital trial claims are implied prior to IRB-approved validation.
          </span>
        </footer>
      </main>
    </div>
  );
}
