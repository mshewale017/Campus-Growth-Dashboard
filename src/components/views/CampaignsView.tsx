import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Plus, X } from 'lucide-react';
import { CampaignAnalytics, CampaignDecision, UserIdentity } from '../../shared/types';
import { formatINR, getTodayIso } from '../../shared/analytics';
import { RagIndicator } from '../ui/RagBadge';

interface CampaignsViewProps {
  campaigns: CampaignAnalytics[];
  identity: UserIdentity;
  onRecordDecision: (id: string, decision: CampaignDecision, reason: string) => Promise<void>;
  onLogSpend: (payload: {
    campaignId: string;
    amount: number;
    date: string;
    category: 'Outreach Tools' | 'Collateral' | 'Events' | 'Travel' | 'Ads';
    note: string;
  }) => Promise<void>;
  isPending: boolean;
}

export function CampaignsView({
  campaigns,
  identity,
  onRecordDecision,
  onLogSpend,
  isPending,
}: CampaignsViewProps) {
  const [editingCampaign, setEditingCampaign] = useState<CampaignAnalytics | null>(null);
  const [decision, setDecision] = useState<CampaignDecision>('Change');
  const [reason, setReason] = useState('');

  const [spendOpen, setSpendOpen] = useState(false);
  const [spendCampId, setSpendCampId] = useState(campaigns[0]?.campaign.id || 'CAMP-1');
  const [spendAmount, setSpendAmount] = useState(5000);
  const [spendCategory, setSpendCategory] = useState<'Outreach Tools' | 'Collateral' | 'Events' | 'Travel' | 'Ads'>('Outreach Tools');
  const [spendNote, setSpendNote] = useState('');

  const isLead = identity.role === 'Sponsorship Lead';

  const openDecisionModal = (ca: CampaignAnalytics) => {
    setEditingCampaign(ca);
    setDecision(ca.recommendedSignal === 'Pending' ? ca.campaign.decision : ca.recommendedSignal);
    setReason(ca.campaign.decisionReason);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            Campaign Experimentation & Decisions
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            SOP Section 8: Scale ≥120% plan · Change 70–120% (1 variable only) · Stop &lt;70% · Enforces 25-contact minimum sample
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSpendOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.1] bg-[#161922] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.05] whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          Log Spend
        </button>
      </div>

      {/* Campaign Comparison Table */}
      <section className="rounded-lg border border-white/[0.07] bg-[#161922] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.07] bg-[#13161E] text-[11px] font-medium text-slate-400">
                <th className="px-5 py-2.5">Campaign</th>
                <th className="px-3 py-2.5 text-right">Contacts (Min 25)</th>
                <th className="px-3 py-2.5 text-right">Conv %</th>
                <th className="px-3 py-2.5 text-right">Win %</th>
                <th className="px-3 py-2.5 text-right">Cash Collected</th>
                <th className="px-3 py-2.5 text-right">Spend</th>
                <th className="px-3 py-2.5 text-right">Cost / ₹1</th>
                <th className="px-3 py-2.5">Signal & Recorded Call</th>
                <th className="px-5 py-2.5"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {campaigns.map((ca) => (
                <tr key={ca.campaign.id} className="hover:bg-white/[0.02]">
                  <td className="px-5 py-3.5 min-w-[230px]">
                    <div className="text-sm font-medium text-slate-100">{ca.campaign.name}</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {ca.campaign.owner} · {ca.campaign.segment}
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-right font-mono-num text-xs">
                    <span className={ca.sampleReached ? 'text-slate-100' : 'text-amber-400'}>
                      {ca.prospectsContacted} / {ca.campaign.minSample}
                    </span>
                  </td>
                  <td className="px-3 py-3.5 text-right font-mono-num text-xs text-slate-200">
                    {ca.contactToConvPct}%
                  </td>
                  <td className="px-3 py-3.5 text-right font-mono-num text-xs text-slate-200">
                    {ca.propToSignedPct}%
                  </td>
                  <td className="px-3 py-3.5 text-right font-mono-num text-sm text-slate-100">
                    {formatINR(ca.cashCollected)}
                  </td>
                  <td className="px-3 py-3.5 text-right font-mono-num text-xs text-slate-300">
                    {formatINR(ca.spendToDate)}
                  </td>
                  <td className="px-3 py-3.5 text-right font-mono-num text-xs text-slate-300">
                    {ca.costPerRupeeCollected !== null ? `₹${ca.costPerRupeeCollected.toFixed(2)}` : '—'}
                  </td>
                  <td className="px-3 py-3.5 min-w-[210px]">
                    <div className="flex items-center gap-2">
                      <RagIndicator status={ca.rag} label={ca.campaign.decision} />
                      {ca.recommendedSignal !== ca.campaign.decision && (
                        <span className="text-[11px] text-slate-400">
                          (Model: {ca.recommendedSignal})
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                      {ca.campaign.decisionReason}
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      disabled={!isLead}
                      onClick={() => openDecisionModal(ca)}
                      title={!isLead ? 'Only Sponsorship Lead can record Scale/Change/Stop' : undefined}
                      className="rounded border border-white/[0.1] px-2.5 py-1 text-xs text-slate-200 hover:bg-white/[0.06] disabled:opacity-40 whitespace-nowrap"
                    >
                      Record Call
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Experiment Hypothesis Cards (Appendix E.1) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {campaigns.map((ca) => (
          <div key={ca.campaign.id} className="rounded-lg border border-white/[0.07] bg-[#161922] p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-mono-num text-slate-400">
                  {ca.campaign.id} · Owner: {ca.campaign.owner} · Avg Cash Share: {ca.avgCashSharePct}%
                </div>
                <h3 className="text-sm font-semibold text-slate-100 mt-1">{ca.campaign.name}</h3>
              </div>
              <RagIndicator status={ca.rag} label={ca.recommendedSignal} />
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{ca.campaign.hypothesis}</p>
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/[0.06] text-xs">
              <div>
                <div className="text-slate-500">Critical Variable</div>
                <div className="text-slate-300 mt-0.5">{ca.campaign.criticalVariable}</div>
              </div>
              <div>
                <div className="text-slate-500">Biggest Risk</div>
                <div className="text-slate-300 mt-0.5">{ca.campaign.biggestRisk}</div>
              </div>
            </div>
            <div className="text-[11px] text-slate-400 pt-1">
              Signal Note: <span className="text-slate-300">{ca.signalReason}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Record Campaign Decision Modal */}
      <Dialog.Root open={Boolean(editingCampaign)} onOpenChange={(o) => !o && setEditingCampaign(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[95vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border border-white/[0.1] bg-[#161922] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-white/[0.07] pb-3">
              <div>
                <Dialog.Title className="text-sm font-semibold text-slate-100">
                  Record Weekly Decision · {editingCampaign?.campaign.id}
                </Dialog.Title>
                <Dialog.Description className="text-xs text-slate-400 mt-0.5">
                  Logged automatically to Change Control Log (SOP Section 12).
                </Dialog.Description>
              </div>
              <Dialog.Close className="p-1 text-slate-400 hover:text-slate-200">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>

            {editingCampaign && !editingCampaign.sampleReached && (
              <div className="mt-3 rounded border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-200">
                Sample size ({editingCampaign.prospectsContacted}/{editingCampaign.campaign.minSample}) is below minimum. Scale and Stop are locked until 25 contacts are reached.
              </div>
            )}

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Decision</label>
                <div className="grid grid-cols-4 gap-2">
                  {(['Scale', 'Change', 'Stop', 'Pending'] as CampaignDecision[]).map((opt) => {
                    const locked =
                      !editingCampaign?.sampleReached && (opt === 'Scale' || opt === 'Stop');
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={locked}
                        onClick={() => setDecision(opt)}
                        className={`rounded border py-2 text-xs font-medium transition-colors ${
                          decision === opt
                            ? 'border-blue-500 bg-blue-600 text-white'
                            : 'border-white/[0.1] bg-[#0F1116] text-slate-300 hover:bg-white/[0.05] disabled:opacity-35'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  One-Line Reasoning *
                </label>
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-white/[0.07]">
                <Dialog.Close asChild>
                  <button
                    type="button"
                    className="rounded border border-white/[0.1] px-3.5 py-1.5 text-xs text-slate-300"
                  >
                    Cancel
                  </button>
                </Dialog.Close>
                <button
                  type="button"
                  disabled={isPending || reason.trim().length < 5 || !editingCampaign}
                  onClick={async () => {
                    if (!editingCampaign) return;
                    await onRecordDecision(editingCampaign.campaign.id, decision, reason);
                    setEditingCampaign(null);
                  }}
                  className="rounded bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  Save Decision
                </button>
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Log Campaign Spend Modal */}
      <Dialog.Root open={spendOpen} onOpenChange={setSpendOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[95vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border border-white/[0.1] bg-[#161922] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-white/[0.07] pb-3">
              <Dialog.Title className="text-sm font-semibold text-slate-100">
                Log Campaign Expense
              </Dialog.Title>
              <Dialog.Close className="p-1 text-slate-400 hover:text-slate-200">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Campaign</label>
                <select
                  value={spendCampId}
                  onChange={(e) => setSpendCampId(e.target.value)}
                  className="w-full rounded border border-white/[0.1] bg-[#0F1116] px-3 py-2 text-xs text-slate-100"
                >
                  {campaigns.map((c) => (
                    <option key={c.campaign.id} value={c.campaign.id}>
                      {c.campaign.id} · {c.campaign.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    value={spendAmount}
                    onChange={(e) => setSpendAmount(Number(e.target.value))}
                    className="w-full rounded border border-white/[0.1] bg-[#0F1116] px-3 py-2 text-xs font-mono-num text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Category</label>
                  <select
                    value={spendCategory}
                    onChange={(e) => setSpendCategory(e.target.value as typeof spendCategory)}
                    className="w-full rounded border border-white/[0.1] bg-[#0F1116] px-3 py-2 text-xs text-slate-100"
                  >
                    {['Outreach Tools', 'Collateral', 'Events', 'Travel', 'Ads'].map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Expense Note *</label>
                <input
                  value={spendNote}
                  onChange={(e) => setSpendNote(e.target.value)}
                  placeholder="e.g. Printed sponsor kits"
                  className="w-full rounded border border-white/[0.1] bg-[#0F1116] px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-white/[0.07]">
                <Dialog.Close asChild>
                  <button type="button" className="rounded border border-white/[0.1] px-3.5 py-1.5 text-xs text-slate-300">
                    Cancel
                  </button>
                </Dialog.Close>
                <button
                  type="button"
                  disabled={isPending || spendNote.trim().length < 2 || spendAmount <= 0}
                  onClick={async () => {
                    await onLogSpend({
                      campaignId: spendCampId,
                      amount: spendAmount,
                      date: getTodayIso(),
                      category: spendCategory,
                      note: spendNote,
                    });
                    setSpendNote('');
                    setSpendOpen(false);
                  }}
                  className="rounded bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  Save Expense
                </button>
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
