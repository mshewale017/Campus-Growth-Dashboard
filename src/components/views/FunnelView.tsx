import { AlertTriangle } from 'lucide-react';
import { DashboardAnalytics, Deal } from '../../shared/types';
import { daysBetween, formatINR, getTodayIso, STAGE_PROBABILITY } from '../../shared/analytics';
import { RagIndicator } from '../ui/RagBadge';

interface FunnelViewProps {
  analytics: DashboardAnalytics;
  deals: Deal[];
  onEditDeal: (deal: Deal) => void;
  onAskCopilotPrompt: (prompt: string) => void;
}

export function FunnelView({
  analytics,
  deals,
  onEditDeal,
  onAskCopilotPrompt,
}: FunnelViewProps) {
  const today = getTodayIso();

  const stalledProposals = deals
    .filter((d) => d.status === 'Open' && d.stage === 'Proposal')
    .map((d) => ({
      deal: d,
      aging: daysBetween(d.lastActivityDate, today),
      cashValue: d.quotedAmount * (d.cashSharePct / 100),
    }))
    .sort((a, b) => b.aging - a.aging);

  return (
    <div className="space-y-6">
      {/* Funnel Bottleneck Diagnosis Banner */}
      <section className="rounded-lg border border-white/[0.07] bg-[#161922] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Weekly Bottleneck Diagnosis: {analytics.bottleneckStage}
            </h2>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              SOP Section 7 Step 2: The stage with the largest conversion shortfall vs. plan determines this week&apos;s primary intervention.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            onAskCopilotPrompt(
              `Where are we losing the most potential cash in the ${analytics.bottleneckStage} stage, and which deals should we focus on this week?`
            )
          }
          className="rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
        >
          Diagnose with Copilot
        </button>
      </section>

      {/* Stage-by-Stage Cohort Funnel Table */}
      <section className="rounded-lg border border-white/[0.07] bg-[#161922] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.07]">
          <h3 className="text-sm font-semibold text-slate-100">Cohort Funnel Progression</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Cumulative cohort reach, cash value, conversion rate vs. Appendix C base plan, and stage status
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.07] bg-[#13161E] text-[11px] font-medium text-slate-400">
                <th className="px-5 py-2.5">Funnel Stage</th>
                <th className="px-4 py-2.5 text-right">Cohort Count</th>
                <th className="px-4 py-2.5 text-right">Active Cash Value</th>
                <th className="px-4 py-2.5 text-right">Conversion</th>
                <th className="px-4 py-2.5 text-right">Plan Benchmark</th>
                <th className="px-4 py-2.5 text-right">vs. Plan</th>
                <th className="px-5 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {analytics.funnel.map((row) => (
                <tr key={row.stage} className="hover:bg-white/[0.02]">
                  <td className="px-5 py-3 text-sm font-medium text-slate-100">
                    <span>{row.stage}</span>
                    {row.isBottleneck && (
                      <span className="ml-2 text-[11px] font-medium text-rose-400">
                        · Bottleneck
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right text-sm font-mono-num text-slate-200">
                    {row.count}
                  </td>
                  <td className="px-4 py-3 text-right text-sm font-mono-num text-slate-200">
                    {formatINR(row.valueCash)}
                  </td>
                  <td className="px-4 py-3 text-right text-sm font-mono-num text-slate-100">
                    {row.conversionPct !== null ? `${row.conversionPct}%` : '—'}
                  </td>
                  <td className="px-4 py-3 text-right text-sm font-mono-num text-slate-400">
                    {row.planConversionPct !== null ? `${row.planConversionPct}%` : '—'}
                  </td>
                  <td className="px-4 py-3 text-right text-sm font-mono-num text-slate-300">
                    {row.vsPlanRatio !== null ? `${Math.round(row.vsPlanRatio * 100)}%` : '—'}
                  </td>
                  <td className="px-5 py-3">
                    {row.conversionPct !== null ? (
                      <RagIndicator status={row.rag} />
                    ) : (
                      <span className="text-xs text-slate-500">Top of funnel</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Stage Probability Reference (Appendix B.1) */}
        <section className="lg:col-span-5 rounded-lg border border-white/[0.07] bg-[#161922] p-5">
          <h3 className="text-sm font-semibold text-slate-100">Projection Stage Probabilities</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Appendix B.1 starting weights applied to open deals (with 3-day pre-festival on-time gate)
          </p>
          <div className="mt-4 divide-y divide-white/[0.06] text-xs">
            {[
              { label: 'Contacted, no reply', prob: STAGE_PROBABILITY.Prospect, rule: '25% × 50% × 25% × 90%' },
              { label: 'Conversation', prob: STAGE_PROBABILITY.Conversation, rule: '50% × 25% × 90%' },
              { label: 'Proposal', prob: STAGE_PROBABILITY.Proposal, rule: '25% × 90%' },
              { label: 'Signed, unpaid', prob: STAGE_PROBABILITY.Signed, rule: 'Collection rate (0% if ≤30d to fest)' },
              { label: 'Paid', prob: STAGE_PROBABILITY.Paid, rule: 'Verified in festival account' },
            ].map((item) => (
              <div key={item.label} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="text-slate-200 font-medium">{item.label}</div>
                  <div className="text-slate-500 text-[11px]">{item.rule}</div>
                </div>
                <div className="font-mono-num text-sm font-semibold text-slate-100">
                  {(item.prob * 100).toFixed(1)}%
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Open Proposals Ordered by Aging */}
        <section className="lg:col-span-7 rounded-lg border border-white/[0.07] bg-[#161922] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.07]">
            <h3 className="text-sm font-semibold text-slate-100">Open Proposals by Aging</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {stalledProposals.length} open proposal(s) · SOP Appendix G suggests lower entry tier for stalled &gt;₹1.5L deals
            </p>
          </div>
          <div className="divide-y divide-white/[0.05]">
            {stalledProposals.map(({ deal, aging, cashValue }) => (
              <div key={deal.id} className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-white/[0.02]">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onEditDeal(deal)}
                    className="text-sm font-medium text-slate-100 hover:text-blue-400 truncate block"
                  >
                    {deal.sponsorName}
                  </button>
                  <div className="text-xs text-slate-400 truncate">
                    {deal.owner} · {deal.nextAction}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-mono-num text-slate-100">{formatINR(cashValue)}</div>
                  <div className={`text-[11px] font-mono-num ${aging > 10 ? 'text-rose-400 font-medium' : 'text-slate-400'}`}>
                    {aging}d since activity
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
