import { useEffect } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { X, AlertCircle } from 'lucide-react';
import {
  Campaign,
  Deal,
  DealFormSchema,
  DealFormValues,
  DEAL_STAGES,
  LOST_REASONS,
  PACKAGE_TIERS,
} from '../../shared/types';
import { getTodayIso } from '../../shared/analytics';
import { OUTREACH_OWNERS } from '../../lib/api';

interface DealFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deal?: Deal | null;
  campaigns: Campaign[];
  defaultOwner?: string;
  onSubmitDeal: (values: DealFormValues, isEdit: boolean) => Promise<void>;
  isPending: boolean;
}

export function DealFormModal({
  open,
  onOpenChange,
  deal,
  campaigns,
  defaultOwner = 'Ananya',
  onSubmitDeal,
  isPending,
}: DealFormModalProps) {
  const isEdit = Boolean(deal);
  const today = getTodayIso();

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<DealFormValues>({
    resolver: zodResolver(DealFormSchema) as never,
    defaultValues: {
      sponsorName: '',
      category: 'Fintech',
      contactName: '',
      campaignId: campaigns[0]?.id || 'CAMP-1',
      owner: defaultOwner,
      stage: 'Conversation',
      status: 'Open',
      quotedAmount: 100000,
      committedAmount: 0,
      packageTier: 'Gold',
      cashSharePct: 100,
      inKindSharePct: 0,
      expectedPaymentDate: today,
      firstContactDate: today,
      conversationDate: today,
      conversationSummary: '',
      proposalSentDate: '',
      signedDate: '',
      documentRef: '',
      invoiceSentDate: '',
      lostReason: '',
      nextAction: '',
      nextActionOwner: defaultOwner,
      nextActionDeadline: today,
      notes: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    if (deal) {
      reset({
        id: deal.id,
        sponsorName: deal.sponsorName,
        category: deal.category,
        contactName: deal.contactName,
        campaignId: deal.campaignId,
        owner: deal.owner,
        stage: deal.stage,
        status: deal.status,
        quotedAmount: deal.quotedAmount,
        committedAmount: deal.committedAmount,
        packageTier: deal.packageTier,
        cashSharePct: deal.cashSharePct,
        inKindSharePct: deal.inKindSharePct,
        expectedPaymentDate: deal.expectedPaymentDate,
        firstContactDate: deal.firstContactDate,
        conversationDate: deal.conversationDate || '',
        conversationSummary: deal.conversationSummary || '',
        proposalSentDate: deal.proposalSentDate || '',
        signedDate: deal.signedDate || '',
        documentRef: deal.documentRef || '',
        invoiceSentDate: deal.invoiceSentDate || '',
        lostReason: deal.lostReason || '',
        nextAction: deal.nextAction || '',
        nextActionOwner: deal.nextActionOwner || deal.owner,
        nextActionDeadline: deal.nextActionDeadline || today,
        notes: deal.notes || '',
      });
    } else {
      reset({
        sponsorName: '',
        category: 'Fintech',
        contactName: '',
        campaignId: campaigns[0]?.id || 'CAMP-1',
        owner: defaultOwner,
        stage: 'Conversation',
        status: 'Open',
        quotedAmount: 100000,
        committedAmount: 0,
        packageTier: 'Gold',
        cashSharePct: 100,
        inKindSharePct: 0,
        expectedPaymentDate: today,
        firstContactDate: today,
        conversationDate: today,
        conversationSummary: '',
        proposalSentDate: '',
        signedDate: '',
        documentRef: '',
        invoiceSentDate: '',
        lostReason: '',
        nextAction: 'Send follow-up tailored deck',
        nextActionOwner: defaultOwner,
        nextActionDeadline: today,
        notes: '',
      });
    }
  }, [open, deal, campaigns, defaultOwner, reset, today]);

  const stage = watch('stage');
  const status = watch('status');
  const cashSharePct = watch('cashSharePct');
  const stageIdx = DEAL_STAGES.indexOf(stage);

  const handleCashShareChange = (val: number) => {
    const clamped = Math.max(0, Math.min(100, Number.isNaN(val) ? 0 : val));
    setValue('cashSharePct', clamped, { shouldValidate: true });
    setValue('inKindSharePct', 100 - clamped, { shouldValidate: true });
  };

  const onValid = async (values: DealFormValues) => {
    await onSubmitDeal(values, isEdit);
    onOpenChange(false);
  };

  const errorList = Object.values(errors).map((e) => e?.message).filter(Boolean);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[95vw] max-w-2xl max-h-[90vh] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border border-white/[0.1] bg-[#161922] p-6 shadow-2xl focus:outline-none">
          <div className="flex items-start justify-between gap-4 border-b border-white/[0.07] pb-4">
            <div>
              <Dialog.Title className="text-base font-semibold text-slate-100">
                {isEdit ? `Edit Deal · ${deal?.sponsorName}` : 'Add New Sponsorship Deal'}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-xs text-slate-400">
                Stage transitions enforce SOP Appendix F.2 evidence fields. Lost deals remain in history and cannot be deleted.
              </Dialog.Description>
            </div>
            <Dialog.Close className="rounded p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-slate-200 transition-colors">
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>

          {errorList.length > 0 && (
            <div className="mt-4 rounded-md border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
              <div>
                <p className="font-medium text-rose-200">Fix required SOP fields before saving:</p>
                <ul className="mt-1 list-disc pl-4 space-y-0.5">
                  {errorList.slice(0, 4).map((msg, i) => (
                    <li key={i}>{String(msg)}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit(onValid)} className="mt-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Sponsor Name *</label>
                <input
                  {...register('sponsorName')}
                  placeholder="e.g. FinServe Labs"
                  className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
                {errors.sponsorName && <p className="mt-1 text-xs text-rose-400">{errors.sponsorName.message}</p>}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Primary Contact *</label>
                <input
                  {...register('contactName')}
                  placeholder="e.g. Rohan Deshmukh"
                  className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
                {errors.contactName && <p className="mt-1 text-xs text-rose-400">{errors.contactName.message}</p>}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Category *</label>
                <select
                  {...register('category')}
                  className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  {['Fintech', 'EdTech', 'SaaS', 'Consumer Apps', 'Mobility', 'Banking', 'HealthTech', 'CleanTech', 'F&B', 'Retail'].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Source Campaign *</label>
                <select
                  {...register('campaignId')}
                  className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.id} · {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Stage, Status, Owner, Tier */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/[0.06]">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Stage *</label>
                <select
                  {...register('stage')}
                  className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-2.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  {DEAL_STAGES.filter((s) => s !== 'Paid' || deal?.stage === 'Paid').map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Status *</label>
                <select
                  {...register('status')}
                  className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-2.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  <option value="Open">Open</option>
                  <option value="Won">Won</option>
                  <option value="Lost">Lost</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Owner *</label>
                <select
                  {...register('owner')}
                  className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-2.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  {OUTREACH_OWNERS.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Package Tier</label>
                <select
                  {...register('packageTier')}
                  className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-2.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  {PACKAGE_TIERS.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>

            {status === 'Lost' && (
              <div className="rounded-md border border-rose-500/25 bg-rose-500/[0.06] p-3">
                <label className="block text-xs font-medium text-rose-300 mb-1.5">
                  Lost Reason Code (Required by SOP Section 6) *
                </label>
                <select
                  {...register('lostReason')}
                  className="w-full rounded-md border border-rose-500/30 bg-[#0F1116] px-3 py-2 text-sm text-slate-100 focus:border-rose-400 focus:outline-none"
                >
                  <option value="">Select reason...</option>
                  {LOST_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r.replace('_', ' ')}
                    </option>
                  ))}
                </select>
                {errors.lostReason && <p className="mt-1 text-xs text-rose-400">{errors.lostReason.message}</p>}
              </div>
            )}

            {/* Financial Fields */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/[0.06]">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Quoted (₹)</label>
                <input
                  type="number"
                  {...register('quotedAmount')}
                  className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-2.5 py-2 text-sm font-mono-num text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Committed (₹){stageIdx >= 3 ? ' *' : ''}
                </label>
                <input
                  type="number"
                  {...register('committedAmount')}
                  className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-2.5 py-2 text-sm font-mono-num text-slate-100 focus:border-blue-500 focus:outline-none"
                />
                {errors.committedAmount && <p className="mt-1 text-xs text-rose-400">{errors.committedAmount.message}</p>}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Cash Share %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={cashSharePct}
                  onChange={(e) => handleCashShareChange(Number(e.target.value))}
                  className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-2.5 py-2 text-sm font-mono-num text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">In-Kind %</label>
                <input
                  type="number"
                  readOnly
                  {...register('inKindSharePct')}
                  className="w-full rounded-md border border-white/[0.06] bg-[#13161E] px-2.5 py-2 text-sm font-mono-num text-slate-400 cursor-not-allowed"
                />
              </div>
            </div>

            {/* Evidence Dates & Refs */}
            <div className="space-y-3 pt-2 border-t border-white/[0.06]">
              <p className="text-xs font-medium text-slate-400">
                Stage Evidence & Chronology (SOP Section 4)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">First Contact Date *</label>
                  <input
                    type="date"
                    {...register('firstContactDate')}
                    className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-2.5 py-1.5 text-xs font-mono-num text-slate-100 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Conversation Date{stageIdx >= 1 ? ' *' : ''}
                  </label>
                  <input
                    type="date"
                    {...register('conversationDate')}
                    className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-2.5 py-1.5 text-xs font-mono-num text-slate-100 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Expected Payment Date *
                  </label>
                  <input
                    type="date"
                    {...register('expectedPaymentDate')}
                    className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-2.5 py-1.5 text-xs font-mono-num text-slate-100 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {stageIdx >= 1 && (
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Interaction Summary (Required for Conversation+) *
                  </label>
                  <input
                    {...register('conversationSummary')}
                    placeholder="Key takeaway from reply, call, or meeting..."
                    className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              )}

              {stageIdx >= 2 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Proposal Sent Date *</label>
                    <input
                      type="date"
                      {...register('proposalSentDate')}
                      className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-2.5 py-1.5 text-xs font-mono-num text-slate-100 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  {stageIdx >= 3 && (
                    <>
                      <div>
                        <label className="block text-xs text-slate-400 mb-1">Signed Date *</label>
                        <input
                          type="date"
                          {...register('signedDate')}
                          className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-2.5 py-1.5 text-xs font-mono-num text-slate-100 focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-400 mb-1">LOI / Agreement Ref *</label>
                        <input
                          {...register('documentRef')}
                          placeholder="e.g. LOI-2026-14"
                          className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Next Action (Required on Open Deals) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-white/[0.06]">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Next Action{status === 'Open' ? ' *' : ''}
                </label>
                <input
                  {...register('nextAction')}
                  placeholder="Concrete next step..."
                  className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Next Action Deadline *</label>
                <input
                  type="date"
                  {...register('nextActionDeadline')}
                  className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-2.5 py-2 text-xs font-mono-num text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/[0.07]">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="rounded-md border border-white/[0.1] px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/[0.05] transition-colors whitespace-nowrap"
                >
                  Cancel
                </button>
              </Dialog.Close>
              <button
                type="submit"
                disabled={isPending}
                className="rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {isPending ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Deal'}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
