import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { AlertTriangle, CheckCircle2, MinusCircle, XCircle } from 'lucide-react';
import { RagStatus } from '../../shared/types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function RagIndicator({
  status,
  label,
  compact = false,
}: {
  status: RagStatus;
  label?: string;
  compact?: boolean;
}) {
  const config = {
    green: {
      icon: CheckCircle2,
      text: label || 'On track',
      cls: 'text-emerald-400',
    },
    amber: {
      icon: AlertTriangle,
      text: label || 'Watch',
      cls: 'text-amber-400',
    },
    red: {
      icon: XCircle,
      text: label || 'At risk',
      cls: 'text-rose-400',
    },
  }[status];

  const Icon = config.icon;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-medium whitespace-nowrap shrink-0',
        compact ? 'text-xs' : 'text-xs',
        config.cls
      )}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{config.text}</span>
    </span>
  );
}

export function StageTextLabel({ stage, status }: { stage: string; status: string }) {
  if (status === 'Lost') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 whitespace-nowrap">
        <MinusCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Lost</span>
      </span>
    );
  }
  const colorMap: Record<string, string> = {
    Prospect: 'text-slate-400',
    Conversation: 'text-sky-400',
    Proposal: 'text-amber-400',
    Signed: 'text-blue-400',
    Paid: 'text-emerald-400',
  };
  return (
    <span className={cn('text-xs font-medium whitespace-nowrap', colorMap[stage] || 'text-slate-300')}>
      {stage}
    </span>
  );
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="divide-y divide-white/[0.06]">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center justify-between px-4 py-3 gap-4 animate-pulse">
          <div className="h-4 w-40 bg-white/[0.06] rounded" />
          <div className="h-4 w-24 bg-white/[0.05] rounded" />
          <div className="h-4 w-20 bg-white/[0.05] rounded" />
          <div className="h-4 w-24 bg-white/[0.06] rounded" />
          <div className="h-4 w-28 bg-white/[0.04] rounded" />
        </div>
      ))}
    </div>
  );
}
