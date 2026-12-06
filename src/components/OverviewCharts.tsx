import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DashboardAnalytics, TargetConfig } from '../shared/types';
import { formatINR, formatLakh } from '../shared/analytics';

interface OverviewChartsProps {
  analytics: DashboardAnalytics;
  target: TargetConfig;
}

export function OverviewCharts({ analytics, target }: OverviewChartsProps) {
  const weeklyChartData = target.weeklyPlan.map((row) => {
    const isCurrent = row.week === target.currentWeek;
    const actualVal = isCurrent ? analytics.cashCollected : row.actualCashCollected;
    // Project linear curve from current week cash to projectedCashBase by week 10
    let projectedVal: number | null = null;
    if (row.week >= target.currentWeek) {
      const progress = (row.week - target.currentWeek) / Math.max(1, 10 - target.currentWeek);
      projectedVal = Math.round(
        analytics.cashCollected + (analytics.projectedCashBase - analytics.cashCollected) * progress
      );
    }
    return {
      label: `W${row.week}`,
      week: row.week,
      planCash: row.plannedCashCollected,
      actualCash: actualVal,
      projectedCash: projectedVal,
    };
  });

  const stageTransitions = analytics.funnel
    .filter((f) => f.conversionPct !== null && f.planConversionPct !== null)
    .map((f) => ({
      name:
        f.stage === 'Conversation'
          ? 'Contact → Conv'
          : f.stage === 'Proposal'
          ? 'Conv → Proposal'
          : f.stage === 'Signed'
          ? 'Proposal → Signed'
          : 'Signed → Cash',
      actual: f.conversionPct ?? 0,
      plan: f.planConversionPct ?? 0,
      count: f.count,
      rag: f.rag,
      isBottleneck: f.isBottleneck,
    }));

  const ragBarColor = (rag: string) => {
    if (rag === 'green') return '#22C55E';
    if (rag === 'amber') return '#F59E0B';
    return '#EF4444';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Cumulative Cash vs Weekly Plan Line Chart */}
      <section className="lg:col-span-7 rounded-lg border border-white/[0.07] bg-[#161922] p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Cumulative Cash vs. Weekly Plan (Weeks 1–10)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Actual verified cash vs. base-case ramp and Week 10 forecast ({formatLakh(analytics.projectedCashBase)})
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-400 whitespace-nowrap">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-blue-500" />
              Actual Cash
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-3 bg-emerald-400" />
              Projected
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-3 border-t border-dashed border-slate-400" />
              Weekly Plan
            </span>
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={weeklyChartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                stroke="#64748B"
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                tickLine={false}
              />
              <YAxis
                stroke="#64748B"
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `₹${(v / 100000).toFixed(0)}L`}
                width={48}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#11141B',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '6px',
                  fontSize: '12px',
                  color: '#E2E8F0',
                }}
                formatter={(value, name) => [
                  formatINR(Number(value ?? 0)),
                  name === 'planCash'
                    ? 'Weekly Plan'
                    : name === 'actualCash'
                    ? 'Actual Collected'
                    : 'Base Projection',
                ]}
              />
              <ReferenceLine
                y={analytics.activeTarget}
                stroke="#3B82F6"
                strokeOpacity={0.45}
                strokeDasharray="4 4"
                label={{
                  value: `Target ${formatLakh(analytics.activeTarget)}`,
                  position: 'insideTopLeft',
                  fill: '#93C5FD',
                  fontSize: 10,
                }}
              />
              <Line
                type="monotone"
                dataKey="planCash"
                stroke="#64748B"
                strokeWidth={1.75}
                strokeDasharray="4 4"
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="projectedCash"
                stroke="#34D399"
                strokeWidth={2}
                strokeDasharray="3 3"
                dot={{ r: 2.5, fill: '#34D399' }}
                connectNulls
              />
              <Line
                type="monotone"
                dataKey="actualCash"
                stroke="#3B82F6"
                strokeWidth={2.5}
                dot={{ r: 3.5, fill: '#3B82F6', strokeWidth: 0 }}
                activeDot={{ r: 5 }}
                connectNulls={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Funnel Conversion vs Plan Bar Chart */}
      <section className="lg:col-span-5 rounded-lg border border-white/[0.07] bg-[#161922] p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Funnel Conversion vs. Plan (%)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Bottleneck: <span className="text-rose-400 font-medium">{analytics.bottleneckStage}</span>
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-400 whitespace-nowrap">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-slate-600" />
              Plan
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />
              Actual (RAG)
            </span>
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stageTransitions} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="name"
                stroke="#64748B"
                tick={{ fill: '#94A3B8', fontSize: 10.5 }}
                axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                tickLine={false}
              />
              <YAxis
                stroke="#64748B"
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `${v}%`}
                domain={[0, 100]}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#11141B',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '6px',
                  fontSize: '12px',
                  color: '#E2E8F0',
                }}
                formatter={(value, name) => [
                  `${Number(value ?? 0)}%`,
                  name === 'plan' ? 'Plan Benchmark' : 'Actual Conversion',
                ]}
              />
              <Bar dataKey="plan" fill="#334155" radius={[3, 3, 0, 0]} barSize={16} />
              <Bar dataKey="actual" radius={[3, 3, 0, 0]} barSize={16}>
                {stageTransitions.map((entry, idx) => (
                  <Cell key={idx} fill={ragBarColor(entry.rag)} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
