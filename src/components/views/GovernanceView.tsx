import { useState } from 'react';
import { Check, Copy, RotateCcw } from 'lucide-react';
import { DashboardAnalytics, DatabaseState, Deal, UserIdentity } from '../../shared/types';
import { formatINR } from '../../shared/analytics';
import { RagIndicator } from '../ui/RagBadge';
import { ConfirmModal } from '../modals/ConfirmModal';

interface GovernanceViewProps {
  state: DatabaseState;
  analytics: DashboardAnalytics;
  identity: UserIdentity;
  onEditDeal: (deal: Deal) => void;
  onRestoreBaseline: () => Promise<void>;
  isRestorePending: boolean;
}

export function GovernanceView({
  state,
  analytics,
  identity,
  onEditDeal,
  onRestoreBaseline,
  isRestorePending,
}: GovernanceViewProps) {
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const canRestore =
    identity.role === 'Sponsorship Lead' || identity.role === 'Data Owner';

  const weeklyReportText = [
    `RISA SPONSORSHIP WEEKLY REPORT · Week ${state.target.currentWeek}/10 (${analytics.daysToFestival} days to festival)`,
    `1. Headline: Cash Collected ${formatINR(analytics.cashCollected)} | Signed Cash ${formatINR(analytics.signedCashValue)} | Projected (Base) ${formatINR(analytics.projectedCashBase)} | Gap to Base ${formatINR(analytics.gapToBaseTarget)} | Gap to Stretch ${formatINR(analytics.gapToStretchTarget)}`,
    `2. Bottleneck Stage: ${analytics.bottleneckStage} | Coverage Ratio: ${analytics.coverageRatio}x`,
    `3. Campaign Decisions: ${analytics.campaigns.map((c) => `${c.campaign.id} (${c.campaign.decision})`).join('; ')}`,
    `4. Collections: ${formatINR(analytics.outstandingReceivables)} unpaid across ${analytics.collections.length} deal(s)`,
    `5. Data Quality: Evidence ${analytics.dataQuality.evidenceCompletenessPct}% | Stale Deals ${analytics.dataQuality.staleDealSharePct}% | Overdue Tasks ${analytics.dataQuality.overdueTaskSharePct}%`,
  ].join('\n');

  const handleCopyReport = async () => {
    await navigator.clipboard.writeText(weeklyReportText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header + Baseline Restore */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            Data Quality, Weekly Report & Change Log
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            SOP Section 9 & 12: Weekly integrity audit, Appendix H.2 report export, and read-only baseline restore
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyReport}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.1] bg-[#161922] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.05] whitespace-nowrap"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied Report' : 'Copy Weekly Report'}
          </button>

          <button
            type="button"
            disabled={!canRestore}
            onClick={() => setRestoreOpen(true)}
            title={!canRestore ? 'Requires Data Owner or Sponsorship Lead role' : undefined}
            className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20 disabled:opacity-40 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restore Baseline
          </button>
        </div>
      </div>

      {/* Data Quality Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="rounded-lg border border-white/[0.07] bg-[#161922] p-4">
          <div className="text-xs text-slate-400">Evidence Completeness</div>
          <div className="text-2xl font-semibold font-mono-num text-slate-50 mt-1">
            {analytics.dataQuality.evidenceCompletenessPct}%
          </div>
          <div className="mt-1">
            <RagIndicator status={analytics.ragFlags.evidenceCompleteness} label="Target ≥ 95%" />
          </div>
        </div>
        <div className="rounded-lg border border-white/[0.07] bg-[#161922] p-4">
          <div className="text-xs text-slate-400">Stale Deals (&gt;10 days)</div>
          <div className="text-2xl font-semibold font-mono-num text-slate-50 mt-1">
            {analytics.dataQuality.staleDealSharePct}%
          </div>
          <div className="mt-1">
            <RagIndicator status={analytics.ragFlags.staleDealShare} label="Target ≤ 10%" />
          </div>
        </div>
        <div className="rounded-lg border border-white/[0.07] bg-[#161922] p-4">
          <div className="text-xs text-slate-400">Overdue Open Tasks</div>
          <div className="text-2xl font-semibold font-mono-num text-slate-50 mt-1">
            {analytics.dataQuality.overdueTaskSharePct}%
          </div>
          <div className="mt-1">
            <RagIndicator status={analytics.ragFlags.overdueTaskShare} label="Target ≤ 10%" />
          </div>
        </div>
        <div className="rounded-lg border border-white/[0.07] bg-[#161922] p-4">
          <div className="text-xs text-slate-400">Task On-Time Completion</div>
          <div className="text-2xl font-semibold font-mono-num text-slate-50 mt-1">
            {analytics.dataQuality.taskCompletionRatePct}%
          </div>
          <div className="text-xs text-slate-400 mt-1">Due tasks finished by deadline</div>
        </div>
      </div>

      {/* Flagged Quality Issues */}
      <section className="rounded-lg border border-white/[0.07] bg-[#161922] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.07]">
          <h3 className="text-sm font-semibold text-slate-100">
            Data Quality & Hygiene Checklist ({analytics.dataQuality.issues.length} flagged)
          </h3>
        </div>
        {analytics.dataQuality.issues.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-emerald-400">
            All SOP Section 9 checks pass cleanly.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {analytics.dataQuality.issues.map((issue) => {
              const deal =
                issue.entityType === 'deal'
                  ? state.deals.find((d) => d.id === issue.entityId)
                  : undefined;
              return (
                <div key={issue.id} className="px-5 py-3 flex items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <RagIndicator status={issue.severity} label={issue.category.replace('_', ' ')} />
                      <span className="text-sm font-medium text-slate-100">{issue.title}</span>
                    </div>
                    <div className="text-xs text-slate-400">
                      {issue.detail} · Owner: {issue.owner}
                    </div>
                  </div>
                  {deal && (
                    <button
                      type="button"
                      onClick={() => onEditDeal(deal)}
                      className="rounded border border-white/[0.1] px-2.5 py-1 text-xs text-slate-200 hover:bg-white/[0.05] whitespace-nowrap"
                    >
                      Fix Deal
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Change Control & Audit Log */}
      <section className="rounded-lg border border-white/[0.07] bg-[#161922] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.07]">
          <h3 className="text-sm font-semibold text-slate-100">Change Control & Audit Log</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Every mutation, campaign decision, payment verification, and target change recorded with actor role & timestamp
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.07] bg-[#13161E] text-[11px] font-medium text-slate-400">
                <th className="px-5 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5">Actor (Role)</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-5 py-2.5">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {state.changeLog.slice(0, 20).map((log) => (
                <tr key={log.id} className="hover:bg-white/[0.02]">
                  <td className="px-5 py-2.5 text-xs font-mono-num text-slate-400 whitespace-nowrap">
                    {log.timestamp.replace('T', ' ').slice(0, 16)}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-200 whitespace-nowrap">
                    {log.actor} <span className="text-slate-500">({log.actorRole})</span>
                  </td>
                  <td className="px-4 py-2.5 text-xs font-mono-num text-blue-400 whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="px-5 py-2.5 text-xs text-slate-300">
                    <div>{log.summary}</div>
                    {log.reason && <div className="text-slate-500 mt-0.5">Reason: {log.reason}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmModal
        open={restoreOpen}
        onOpenChange={setRestoreOpen}
        title="Restore Working Data from Read-Only Baseline?"
        description="Per SOP Section 12 & Appendix I.1, this resets deals, payments, tasks, and campaign edits back to the untouched Week 6 baseline snapshot so you can re-run tests cleanly."
        confirmLabel="Restore Baseline"
        destructive
        isPending={isRestorePending}
        onConfirm={onRestoreBaseline}
      />
    </div>
  );
}
