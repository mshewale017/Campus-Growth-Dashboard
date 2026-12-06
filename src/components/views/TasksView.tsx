import { useMemo, useState } from 'react';
import { Plus, UserCheck } from 'lucide-react';
import { TaskItem, TaskStatus, TASK_STATUSES, UserIdentity } from '../../shared/types';
import { getTodayIso } from '../../shared/analytics';
import { OUTREACH_OWNERS } from '../../lib/api';

interface TasksViewProps {
  tasks: TaskItem[];
  identity: UserIdentity;
  onCreateTaskOpen: () => void;
  onUpdateTask: (id: string, payload: Partial<TaskItem>) => Promise<void>;
}

export function TasksView({
  tasks,
  identity,
  onCreateTaskOpen,
  onUpdateTask,
}: TasksViewProps) {
  const today = getTodayIso();
  const [ownerFilter, setOwnerFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('OPEN');

  const ownerLoad = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tasks) {
      if (t.status !== 'Done' && t.status !== 'Cancelled') {
        map.set(t.owner, (map.get(t.owner) ?? 0) + 1);
      }
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [tasks]);

  const filtered = useMemo(() => {
    return tasks.filter((t) => {
      if (ownerFilter !== 'ALL' && t.owner !== ownerFilter) return false;
      if (statusFilter === 'OPEN' && (t.status === 'Done' || t.status === 'Cancelled')) return false;
      if (statusFilter !== 'ALL' && statusFilter !== 'OPEN' && t.status !== statusFilter) return false;
      return true;
    });
  }, [tasks, ownerFilter, statusFilter]);

  const priorityColor = (p: TaskItem['priority']) =>
    p === 'P1' ? 'text-rose-400' : p === 'P2' ? 'text-amber-400' : 'text-slate-400';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-100">Action Tasks & Owner Load</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            SOP Section 6: Mark finished work Done immediately so stale tasks do not distort bottleneck metrics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {OUTREACH_OWNERS.includes(identity.name) && (
            <button
              type="button"
              onClick={() => setOwnerFilter((p) => (p === identity.name ? 'ALL' : identity.name))}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                ownerFilter === identity.name
                  ? 'border-blue-500/40 bg-blue-500/15 text-blue-300'
                  : 'border-white/[0.1] bg-[#161922] text-slate-300 hover:bg-white/[0.05]'
              }`}
            >
              <UserCheck className="h-3.5 w-3.5" />
              My Tasks
            </button>
          )}
          <select
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            className="rounded-md border border-white/[0.1] bg-[#161922] px-2.5 py-1.5 text-xs text-slate-200"
          >
            <option value="ALL">All Owners</option>
            {Array.from(new Set(tasks.map((t) => t.owner))).map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-white/[0.1] bg-[#161922] px-2.5 py-1.5 text-xs text-slate-200"
          >
            <option value="OPEN">Open Tasks</option>
            <option value="ALL">All Tasks</option>
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={onCreateTaskOpen}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-500 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            New Task
          </button>
        </div>
      </div>

      {/* Owner Load Strip */}
      <div className="flex flex-wrap items-center gap-4 rounded-lg border border-white/[0.07] bg-[#161922] px-5 py-3 text-xs">
        <span className="text-slate-400 font-medium">Open Owner Load:</span>
        {ownerLoad.map(([owner, count]) => (
          <button
            key={owner}
            type="button"
            onClick={() => setOwnerFilter((p) => (p === owner ? 'ALL' : owner))}
            className={`font-mono-num transition-colors ${
              ownerFilter === owner ? 'text-blue-400 font-semibold' : 'text-slate-300 hover:text-white'
            }`}
          >
            {owner}: {count}
          </button>
        ))}
      </div>

      {/* Task List */}
      <section className="rounded-lg border border-white/[0.07] bg-[#161922] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-200">No tasks in this view</p>
            <p className="text-xs text-slate-400 mt-1">Create a new action task or ask the AI Copilot to propose one.</p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {filtered.map((t) => {
              const isOverdue = t.status !== 'Done' && t.status !== 'Cancelled' && t.deadline < today;
              return (
                <div
                  key={t.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02]"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`font-mono-num font-semibold ${priorityColor(t.priority)}`}>
                        {t.priority}
                      </span>
                      <span className="text-slate-100 text-sm font-medium">{t.title}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span>{t.linkedLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>Owner: {t.owner}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-mono-num ${isOverdue ? 'text-rose-400 font-medium' : ''}`}>
                        Due {t.deadline}{isOverdue ? ' (Overdue)' : ''}
                      </span>
                      {t.createdBy === 'copilot' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-blue-400">Copilot-proposed (Approved by {t.confirmedBy || 'Lead'})</span>
                        </>
                      )}
                      {t.status === 'Blocked' && t.blockedBy && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-400">
                            Blocked by {t.blockedBy}: {t.blockedReason}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={t.status}
                      onChange={(e) => {
                        const nextStatus = e.target.value as TaskStatus;
                        if (nextStatus === 'Blocked' && !t.blockedBy) {
                          onUpdateTask(t.id, {
                            status: 'Blocked',
                            blockedBy: 'Sponsorship Lead',
                            blockedReason: 'Escalated for review',
                          });
                        } else {
                          onUpdateTask(t.id, { status: nextStatus });
                        }
                      }}
                      className="rounded border border-white/[0.1] bg-[#0F1116] px-2.5 py-1.5 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
                    >
                      {TASK_STATUSES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
