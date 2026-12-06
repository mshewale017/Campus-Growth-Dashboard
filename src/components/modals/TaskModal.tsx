import { useEffect } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { z } from 'zod';
import { Campaign, Deal, TaskFormSchema, TASK_STATUSES } from '../../shared/types';
import { getTodayIso } from '../../shared/analytics';
import { OUTREACH_OWNERS } from '../../lib/api';

type TaskFormValues = z.infer<typeof TaskFormSchema>;

interface TaskModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deals: Deal[];
  campaigns: Campaign[];
  defaultOwner?: string;
  onSubmitTask: (values: TaskFormValues) => Promise<void>;
  isPending: boolean;
}

export function TaskModal({
  open,
  onOpenChange,
  deals,
  campaigns,
  defaultOwner = 'Ananya',
  onSubmitTask,
  isPending,
}: TaskModalProps) {
  const today = getTodayIso();

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<TaskFormValues>({
    resolver: zodResolver(TaskFormSchema) as never,
    defaultValues: {
      title: '',
      linkedType: 'deal',
      linkedId: deals[0]?.id || '',
      linkedLabel: deals[0]?.sponsorName || 'General',
      owner: defaultOwner,
      priority: 'P2',
      status: 'Not started',
      blockedBy: '',
      blockedReason: '',
      deadline: today,
      createdBy: 'person',
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        title: '',
        linkedType: 'deal',
        linkedId: deals[0]?.id || '',
        linkedLabel: deals[0]?.sponsorName || 'General',
        owner: defaultOwner,
        priority: 'P2',
        status: 'Not started',
        blockedBy: '',
        blockedReason: '',
        deadline: today,
        createdBy: 'person',
      });
    }
  }, [open, deals, defaultOwner, reset, today]);

  const linkedType = watch('linkedType');
  const status = watch('status');

  const onValid = async (values: TaskFormValues) => {
    let label = 'General';
    if (values.linkedType === 'deal') {
      label = deals.find((d) => d.id === values.linkedId)?.sponsorName || values.linkedId;
    } else if (values.linkedType === 'campaign') {
      label = campaigns.find((c) => c.id === values.linkedId)?.name || values.linkedId;
    }
    await onSubmitTask({ ...values, linkedLabel: label });
    onOpenChange(false);
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[95vw] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-lg border border-white/[0.1] bg-[#161922] p-6 shadow-2xl focus:outline-none">
          <div className="flex items-start justify-between gap-4 border-b border-white/[0.07] pb-3.5">
            <div>
              <Dialog.Title className="text-base font-semibold text-slate-100">
                Create Action Task
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-xs text-slate-400">
                SOP Appendix G requires an owner, priority (P1=48h, P2=1w, P3=2w), and deadline.
              </Dialog.Description>
            </div>
            <Dialog.Close className="rounded p-1 text-slate-400 hover:bg-white/[0.06] hover:text-slate-200">
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit(onValid)} className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Action Title *</label>
              <input
                {...register('title')}
                placeholder="e.g. Send revised 2-tier proposal to StreamLine Audio"
                className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
              {errors.title && <p className="mt-1 text-xs text-rose-400">{errors.title.message}</p>}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Linked To</label>
                <select
                  {...register('linkedType')}
                  onChange={(e) => {
                    const nextType = e.target.value as 'deal' | 'campaign' | 'general';
                    setValue('linkedType', nextType);
                    if (nextType === 'deal') setValue('linkedId', deals[0]?.id || '');
                    else if (nextType === 'campaign') setValue('linkedId', campaigns[0]?.id || '');
                    else setValue('linkedId', '');
                  }}
                  className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-2.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  <option value="deal">Deal</option>
                  <option value="campaign">Campaign</option>
                  <option value="general">General</option>
                </select>
              </div>

              {linkedType !== 'general' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">Record</label>
                  <select
                    {...register('linkedId')}
                    className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-2.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                  >
                    {linkedType === 'deal'
                      ? deals.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.sponsorName} ({d.stage})
                          </option>
                        ))
                      : campaigns.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.id} · {c.name}
                          </option>
                        ))}
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Owner *</label>
                <select
                  {...register('owner')}
                  className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-2.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  {OUTREACH_OWNERS.concat(['Vikram']).map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Priority *</label>
                <select
                  {...register('priority')}
                  className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-2.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  <option value="P1">P1 (48h)</option>
                  <option value="P2">P2 (1 wk)</option>
                  <option value="P3">P3 (2 wk)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Deadline *</label>
                <input
                  type="date"
                  {...register('deadline')}
                  className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-2.5 py-2 text-xs font-mono-num text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Status</label>
              <select
                {...register('status')}
                className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-2.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            {status === 'Blocked' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-md border border-amber-500/25 bg-amber-500/[0.06] p-3">
                <div>
                  <label className="block text-xs font-medium text-amber-300 mb-1">Unblocker Person *</label>
                  <input
                    {...register('blockedBy')}
                    placeholder="Who can unblock this?"
                    className="w-full rounded-md border border-amber-500/30 bg-[#0F1116] px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none"
                  />
                  {errors.blockedBy && <p className="mt-1 text-xs text-rose-400">{errors.blockedBy.message}</p>}
                </div>
                <div>
                  <label className="block text-xs font-medium text-amber-300 mb-1">Blocker Reason</label>
                  <input
                    {...register('blockedReason')}
                    placeholder="Reason..."
                    className="w-full rounded-md border border-amber-500/30 bg-[#0F1116] px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/[0.07]">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="rounded-md border border-white/[0.1] px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/[0.05] whitespace-nowrap"
                >
                  Cancel
                </button>
              </Dialog.Close>
              <button
                type="submit"
                disabled={isPending}
                className="rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
              >
                {isPending ? 'Creating...' : 'Create Task'}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
