import { CollectionAlert, DashboardAnalytics, Deal, Payment, UserIdentity } from '../../shared/types';
import { formatINR } from '../../shared/analytics';
import { RagIndicator } from '../ui/RagBadge';

interface CollectionsViewProps {
  analytics: DashboardAnalytics;
  deals: Deal[];
  payments: Payment[];
  identity: UserIdentity;
  onVerifyPayment: (deal: Deal) => void;
  onLogFollowUp: (dealId: string) => Promise<void>;
}

export function CollectionsView({
  analytics,
  deals,
  payments,
  identity,
  onVerifyPayment,
  onLogFollowUp,
}: CollectionsViewProps) {
  const canVerify =
    identity.role === 'Finance Lead' || identity.role === 'Sponsorship Lead';

  const urgencyRag = (u: CollectionAlert['urgency']) => {
    if (u === 'high_risk_30d' || u === 'escalate_21d') return 'red' as const;
    if (u === 'followup_14d' || u === 'followup_7d' || u === 'invoice_due') return 'amber' as const;
    return 'green' as const;
  };

  return (
    <div className="space-y-6">
      {/* Collections Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-lg border border-white/[0.07] bg-[#161922] p-4">
          <div className="text-xs text-slate-400">Outstanding Signed Receivables</div>
          <div className="text-2xl font-semibold font-mono-num text-slate-50 mt-1">
            {formatINR(analytics.outstandingReceivables)}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            Across {analytics.collections.length} unpaid signed deal(s)
          </div>
        </div>
        <div className="rounded-lg border border-white/[0.07] bg-[#161922] p-4">
          <div className="text-xs text-slate-400">Average Days to Collect</div>
          <div className="text-2xl font-semibold font-mono-num text-slate-50 mt-1">
            {analytics.avgDaysToCollect !== null ? `${analytics.avgDaysToCollect} days` : '—'}
          </div>
          <div className="mt-1">
            <RagIndicator status={analytics.ragFlags.avgDaysToCollect} label="Target ≤ 14 days" />
          </div>
        </div>
        <div className="rounded-lg border border-white/[0.07] bg-[#161922] p-4">
          <div className="text-xs text-slate-400">Invoice Follow-up SLA</div>
          <div className="text-2xl font-semibold font-mono-num text-slate-50 mt-1">
            {analytics.dataQuality.followUpSlaPct}%
          </div>
          <div className="text-xs text-slate-400 mt-1">
            SOP rules: 3d invoice · 7d/14d follow-up · 21d escalate
          </div>
        </div>
      </div>

      {/* Unpaid Signed Deals Sorted by Age */}
      <section className="rounded-lg border border-white/[0.07] bg-[#161922] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Signed Deals Awaiting Payment (Sorted by Age)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              SOP Section 8: Finance Lead verifies UTR payments; deals unpaid ≤30d before festival drop from Base forecast
            </p>
          </div>
          {!canVerify && (
            <span className="text-xs text-amber-400">
              Switch role to Finance Lead or Sponsorship Lead to verify payments
            </span>
          )}
        </div>

        {analytics.collections.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-slate-400">
            All signed deals have been collected and verified.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.07] bg-[#13161E] text-[11px] font-medium text-slate-400">
                  <th className="px-5 py-2.5">Sponsor</th>
                  <th className="px-3 py-2.5">Owner</th>
                  <th className="px-3 py-2.5 text-right">Signed Age</th>
                  <th className="px-3 py-2.5 text-right">Outstanding Cash</th>
                  <th className="px-3 py-2.5">Expected Pay</th>
                  <th className="px-3 py-2.5">Collection SLA Status</th>
                  <th className="px-5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {analytics.collections.map((c) => {
                  const deal = deals.find((d) => d.id === c.dealId);
                  return (
                    <tr key={c.dealId} className="hover:bg-white/[0.02]">
                      <td className="px-5 py-3 text-sm font-medium text-slate-100">
                        {c.sponsorName}
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-300">{c.owner}</td>
                      <td className="px-3 py-3 text-right font-mono-num text-xs text-slate-200">
                        {c.daysSinceSigned}d
                      </td>
                      <td className="px-3 py-3 text-right font-mono-num text-sm text-slate-100">
                        {formatINR(c.outstandingCash)}
                      </td>
                      <td className="px-3 py-3 font-mono-num text-xs text-slate-400">
                        {c.expectedPaymentDate}
                      </td>
                      <td className="px-3 py-3">
                        <RagIndicator status={urgencyRag(c.urgency)} label={c.ruleLabel} />
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onLogFollowUp(c.dealId)}
                            className="rounded border border-white/[0.1] px-2.5 py-1 text-xs text-slate-300 hover:bg-white/[0.05] whitespace-nowrap"
                          >
                            Log Follow-up
                          </button>
                          {deal && (
                            <button
                              type="button"
                              disabled={!canVerify}
                              onClick={() => onVerifyPayment(deal)}
                              className="rounded bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-40 whitespace-nowrap"
                            >
                              Verify Payment
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Verified Payment Ledger */}
      <section className="rounded-lg border border-white/[0.07] bg-[#161922] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.07]">
          <h3 className="text-sm font-semibold text-slate-100">Verified Cash Ledger</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.07] bg-[#13161E] text-[11px] font-medium text-slate-400">
                <th className="px-5 py-2.5">Sponsor</th>
                <th className="px-4 py-2.5">Date Received</th>
                <th className="px-4 py-2.5">Bank / UTR Reference</th>
                <th className="px-4 py-2.5">Verified By</th>
                <th className="px-5 py-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {payments.map((p) => {
                const deal = deals.find((d) => d.id === p.dealId);
                return (
                  <tr key={p.id} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-2.5 text-sm text-slate-100">
                      {deal?.sponsorName || p.dealId}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-mono-num text-slate-400">
                      {p.dateReceived}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-mono-num text-slate-300">
                      {p.reference}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-400">{p.verifiedBy}</td>
                    <td className="px-5 py-2.5 text-right text-sm font-mono-num text-emerald-400">
                      {formatINR(p.amount)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
