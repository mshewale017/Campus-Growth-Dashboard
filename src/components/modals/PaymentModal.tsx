import { useEffect } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { z } from 'zod';
import { PaymentFormSchema } from '../../shared/types';
import { formatINR, getTodayIso } from '../../shared/analytics';

type PaymentFormValues = z.infer<typeof PaymentFormSchema>;

interface PaymentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dealId: string;
  sponsorName: string;
  outstandingCash: number;
  verifierName: string;
  onSubmitPayment: (values: PaymentFormValues) => Promise<void>;
  isPending: boolean;
}

export function PaymentModal({
  open,
  onOpenChange,
  dealId,
  sponsorName,
  outstandingCash,
  verifierName,
  onSubmitPayment,
  isPending,
}: PaymentModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PaymentFormValues>({
    resolver: zodResolver(PaymentFormSchema) as never,
    defaultValues: {
      dealId,
      amount: outstandingCash,
      dateReceived: getTodayIso(),
      reference: '',
      verifiedBy: verifierName,
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        dealId,
        amount: outstandingCash,
        dateReceived: getTodayIso(),
        reference: '',
        verifiedBy: verifierName,
      });
    }
  }, [open, dealId, outstandingCash, verifierName, reset]);

  const onValid = async (values: PaymentFormValues) => {
    await onSubmitPayment(values);
    onOpenChange(false);
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[95vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border border-white/[0.1] bg-[#161922] p-6 shadow-2xl focus:outline-none">
          <div className="flex items-start justify-between gap-4 border-b border-white/[0.07] pb-3.5">
            <div>
              <Dialog.Title className="text-base font-semibold text-slate-100">
                Verify Payment · {sponsorName}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-xs text-slate-400">
                Outstanding cash due: <span className="font-mono-num text-slate-200">{formatINR(outstandingCash)}</span>. Once verified payments equal committed cash, the deal advances to Paid.
              </Dialog.Description>
            </div>
            <Dialog.Close className="rounded p-1 text-slate-400 hover:bg-white/[0.06] hover:text-slate-200">
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit(onValid)} className="mt-4 space-y-4">
            <input type="hidden" {...register('dealId')} />

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Amount Received (₹) *</label>
              <input
                type="number"
                {...register('amount')}
                className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-3 py-2 text-sm font-mono-num text-slate-100 focus:border-blue-500 focus:outline-none"
              />
              {errors.amount && <p className="mt-1 text-xs text-rose-400">{errors.amount.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Date Received *</label>
              <input
                type="date"
                {...register('dateReceived')}
                className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-3 py-2 text-sm font-mono-num text-slate-100 focus:border-blue-500 focus:outline-none"
              />
              {errors.dateReceived && <p className="mt-1 text-xs text-rose-400">{errors.dateReceived.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Bank / UTR Reference *</label>
              <input
                {...register('reference')}
                placeholder="e.g. UTR-HDFC-9941201"
                className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-3 py-2 text-sm font-mono-num text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
              {errors.reference && <p className="mt-1 text-xs text-rose-400">{errors.reference.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Verified By *</label>
              <input
                {...register('verifiedBy')}
                className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              />
              {errors.verifiedBy && <p className="mt-1 text-xs text-rose-400">{errors.verifiedBy.message}</p>}
            </div>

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
                {isPending ? 'Verifying...' : 'Verify Payment'}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
