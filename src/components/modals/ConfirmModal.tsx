import * as Dialog from '@radix-ui/react-dialog';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  isPending?: boolean;
  onConfirm: () => Promise<void> | void;
  children?: React.ReactNode;
}

export function ConfirmModal({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive = false,
  isPending = false,
  onConfirm,
  children,
}: ConfirmModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[95vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border border-white/[0.1] bg-[#161922] p-6 shadow-2xl focus:outline-none">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 rounded-md p-2 ${
                  destructive ? 'bg-rose-500/15 text-rose-400' : 'bg-blue-500/15 text-blue-400'
                }`}
              >
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div>
                <Dialog.Title className="text-sm font-semibold text-slate-100">{title}</Dialog.Title>
                <Dialog.Description className="mt-1 text-xs leading-relaxed text-slate-400">
                  {description}
                </Dialog.Description>
              </div>
            </div>
            <Dialog.Close className="rounded p-1 text-slate-400 hover:bg-white/[0.06]">
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>

          {children && <div className="mt-4">{children}</div>}

          <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-white/[0.07] pt-4">
            <Dialog.Close asChild>
              <button
                type="button"
                className="rounded-md border border-white/[0.1] px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-white/[0.05] whitespace-nowrap"
              >
                Cancel
              </button>
            </Dialog.Close>
            <button
              type="button"
              disabled={isPending}
              onClick={async () => {
                await onConfirm();
                onOpenChange(false);
              }}
              className={`rounded-md px-3.5 py-2 text-xs font-medium text-white disabled:opacity-50 whitespace-nowrap ${
                destructive ? 'bg-rose-600 hover:bg-rose-500' : 'bg-blue-600 hover:bg-blue-500'
              }`}
            >
              {isPending ? 'Working...' : confirmLabel}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
