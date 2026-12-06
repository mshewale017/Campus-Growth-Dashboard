import { useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2 } from 'lucide-react';
import {
  DashboardAnalytics,
  DatabaseState,
  Deal,
  ForecastScenario,
  LostReason,
  UserIdentity,
} from '../../shared/types';
import { formatINR, formatLakh } from '../../shared/analytics';
import { RagIndicator } from '../ui/RagBadge';
import { OverviewCharts } from '../OverviewCharts';
import { DealsTable } from '../DealsTable';

interface OverviewViewProps {
  state: DatabaseState;
  analytics: DashboardAnalytics;
  identity: UserIdentity;
  isLoading: boolean;
  onToggleTargetMode: (mode: 'base' | 'stretch') => void;
  onEditDeal: (deal: Deal) => void;
  onVerifyPayment: (deal: Deal) => void;
  onBulkAction: (payload: {
    dealIds: string[];
    action: 'reassign_owner' | 'mark_lost' | 'log_followup';
    owner?: string;
    lostReason?: LostReason;
  }) => Promise<void>;
  isBulkPending: boolean;
  onNavigateTab: (tab: string) => void;
}

export function OverviewView({
  state,
  analytics,
  identity,
  isLoading,
  onToggleTargetMode,
  onEditDeal,
  onVerifyPayment,
  onBulkAction,
  isBulkPending,
  onNavigateTab,
}: OverviewViewProps) {
  const [scenario, setScenario] = useState<ForecastScenario>('base');

  const projectedForScenario =
    scenario === 'downside'
      ? analytics.projectedCashDownside
      : scenario === 'upside'
      ? analytics.projectedCashUpside
      : analytics.projectedCashBase;

  const scenarioGap = analytics.activeTarget - projectedForScenario;
  const scenarioPct =
    analytics.activeTarget > 0 ? (projectedForScenario / analytics.activeTarget) * 100 : 100;

  return (
    <div className="space-y-6">
      {/* DOMINANT PRIMARY FOCUS: Will we hit our sponsorship cash target before the festival? */}
      <section className="rounded-lg border border-white/[0.08] bg-[#161922] p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-400">
              <span>Week {state.target.currentWeek} of 10</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num text-slate-300">{analytics.daysToFestival} days to festival</span>
              <span aria-hidden="true">·</span>
              <RagIndicator
                status={analytics.ragFlags.projectedVsTarget}
                label={
                  scenarioGap <= 0
                    ? 'On pace to clear target'
                    : `${formatLakh(scenarioGap)} projected shortfall`
                }
              />
            </div>

            <div className="flex flex-wrap items-baseline gap-4 pt-1">
              <div>
                <div className="text-xs text-slate-400">Projected Collectible Cash ({scenario})</div>
                <div className="text-3xl sm:text-4xl font-semibold font-mono-num text-slate-50 tracking-tight mt-0.5">
                  {formatINR(projectedForScenario)}
                </div>
              </div>
              <div className="text-sm text-slate-400 font-mono-num">
                / {formatINR(analytics.activeTarget)}{' '}
                <span className="text-slate-500">
                  ({scenarioPct.toFixed(1)}% of {state.target.activeTargetMode} target)
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              Primary bottleneck: <span className="text-slate-200 font-medium">{analytics.bottleneckStage}</span>.{' '}
              Need <span className="font-mono-num text-slate-200">{formatINR(analytics.requiredWeeklyRunRate)}/wk</span> across the remaining{' '}
              {(analytics.daysToFestival / 7).toFixed(1)} weeks to close cash target.
            </p>
          </div>

          {/* Controls: Scenario & Target Mode */}
          <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-3 shrink-0">
            <div className="flex items-center gap-1 rounded-md bg-[#0F1116] p-1 border border-white/[0.07]">
              {(['base', 'stretch'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  disabled={identity.role !== 'Sponsorship Lead'}
                  onClick={() => onToggleTargetMode(mode)}
                  title={
                    identity.role !== 'Sponsorship Lead'
                      ? 'Only Sponsorship Lead can switch active target'
                      : undefined
                  }
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    state.target.activeTargetMode === mode
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-200 disabled:opacity-50'
                  }`}
                >
                  {mode === 'base' ? 'Base ₹20L' : 'Stretch ₹30L'}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-md bg-[#0F1116] p-1 border border-white/[0.07]">
              {(['downside', 'base', 'upside'] as const).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => setScenario(sc)}
                  className={`px-2.5 py-1 text-xs font-medium rounded capitalize transition-colors whitespace-nowrap ${
                    scenario === sc
                      ? 'bg-white/[0.1] text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {sc}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Recovery Plan Strip (SOP Section 8) when triggered */}
        {analytics.recoveryPlanTriggered && (
          <div className="mt-5 pt-4 border-t border-white/[0.07] flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs">
              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-amber-300">
                  Recovery Plan Active (SOP Section 8):
                </span>{' '}
                <span className="text-slate-300">
                  Reallocate stopped campaign hours to Warm Network · Re-open timing/no-response lost deals · Offer starter tiers on stalled proposals · Hold discretionary spend until cash clears.
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('campaigns')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap shrink-0"
            >
              Review Campaigns <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </section>

      {/* 4 Key Supporting KPI Cards (Single-Elevation, 1px hairline border, Tabular Numerals) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-lg border border-white/[0.07] bg-[#161922] p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-400">Cash Collected</span>
            <RagIndicator
              status={analytics.ragFlags.cumulativeCashVsPlan}
              label={`${analytics.cumulativeCashVsPlanPct}% of W${state.target.currentWeek} plan`}
            />
          </div>
          <div>
            <div className="text-2xl font-semibold font-mono-num text-slate-50">
              {formatINR(analytics.cashCollected)}
            </div>
            <div className="text-xs text-slate-400 mt-1 font-mono-num">
              Plan W{state.target.currentWeek}: {formatINR(analytics.weekPlanCash)} · {analytics.returnMultiple ?? 0}x return
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-white/[0.07] bg-[#161922] p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-400">Signed Cash & Receivables</span>
            <RagIndicator
              status={analytics.ragFlags.dealConcentration}
              label={`Top deal ${analytics.dealConcentrationPct}%`}
            />
          </div>
          <div>
            <div className="text-2xl font-semibold font-mono-num text-slate-50">
              {formatINR(analytics.signedCashValue)}
            </div>
            <div className="text-xs text-slate-400 mt-1 font-mono-num">
              Unpaid: {formatINR(analytics.outstandingReceivables)} · Avg {formatLakh(analytics.avgDealSize)}
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-white/[0.07] bg-[#161922] p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-400">Weighted Pipeline</span>
            <RagIndicator
              status={analytics.ragFlags.coverageRatio}
              label={`${analytics.coverageRatio}x coverage`}
            />
          </div>
          <div>
            <div className="text-2xl font-semibold font-mono-num text-slate-50">
              {formatINR(analytics.weightedPipelineCash)}
            </div>
            <div className="text-xs text-slate-400 mt-1 font-mono-num">
              Unweighted open: {formatINR(analytics.pipelineCashValue)}
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-white/[0.07] bg-[#161922] p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-400">Data & Execution Health</span>
            {analytics.dataQuality.issues.length === 0 ? (
              <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" /> Clean
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onNavigateTab('governance')}
                className="text-xs font-medium text-amber-400 hover:underline"
              >
                {analytics.dataQuality.issues.length} open flags
              </button>
            )}
          </div>
          <div>
            <div className="text-2xl font-semibold font-mono-num text-slate-50">
              {analytics.dataQuality.evidenceCompletenessPct}%
            </div>
            <div className="text-xs text-slate-400 mt-1 font-mono-num">
              Stale deals: {analytics.dataQuality.staleDealSharePct}% · Overdue tasks: {analytics.dataQuality.overdueTaskSharePct}%
            </div>
          </div>
        </div>
      </div>

      {/* Line & Bar Charts */}
      <OverviewCharts analytics={analytics} target={state.target} />

      {/* Core Deals Data Grid */}
      <DealsTable
        deals={state.deals}
        campaigns={state.campaigns}
        identity={identity}
        isLoading={isLoading}
        onEditDeal={onEditDeal}
        onVerifyPayment={onVerifyPayment}
        onBulkAction={onBulkAction}
        isBulkPending={isBulkPending}
      />
    </div>
  );
}
