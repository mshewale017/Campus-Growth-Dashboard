import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertCircle,
  Check,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { UserIdentity } from '../shared/types';
import {
  CopilotProposal,
  OUTREACH_OWNERS,
  useAskCopilot,
  useConfirmCopilotTasks,
} from '../lib/api';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  asOf?: string;
  citedMetrics?: string[];
  dataGaps?: string[];
  proposedTasks?: Array<CopilotProposal & { status: 'pending' | 'confirmed' | 'dismissed' }>;
}

interface CopilotDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  identity: UserIdentity;
  seedPrompt?: string | null;
  onClearSeedPrompt?: () => void;
}

const SAMPLE_PROMPTS = [
  'Where are we losing the most potential cash?',
  'Which campaign should we scale or stop, and why?',
  'Create tasks for overdue payments and stale proposals',
  'If win rate rises to 30%, what happens to projected cash?',
  'What is Kinetix EV CMO’s phone number?',
];

export function CopilotDrawer({
  open,
  onOpenChange,
  identity,
  seedPrompt,
  onClearSeedPrompt,
}: CopilotDrawerProps) {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [lastError, setLastError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const askMutation = useAskCopilot(identity);
  const confirmTasksMutation = useConfirmCopilotTasks(identity);

  useEffect(() => {
    if (open && seedPrompt) {
      setInput(seedPrompt);
      onClearSeedPrompt?.();
    }
  }, [open, seedPrompt, onClearSeedPrompt]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, askMutation.isPending]);

  const sendQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || askMutation.isPending) return;

    setLastError(null);
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const history = messages.map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, userMsg]);
    setInput('');

    try {
      const res = await askMutation.mutateAsync({ question: trimmed, history });
      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: res.answer,
        asOf: res.asOf,
        citedMetrics: res.citedMetrics || [],
        dataGaps: res.dataGaps || [],
        proposedTasks: (res.proposedTasks || []).map((t) => ({
          ...t,
          status: 'pending',
        })),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Copilot request failed.';
      setLastError(msg);
    }
  };

  const updateProposalField = (
    msgId: string,
    taskIdx: number,
    patch: Partial<CopilotProposal>
  ) => {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msgId || !m.proposedTasks) return m;
        const nextTasks = m.proposedTasks.map((t, idx) =>
          idx === taskIdx ? { ...t, ...patch } : t
        );
        return { ...m, proposedTasks: nextTasks };
      })
    );
  };

  const handleConfirmProposal = async (msgId: string, taskIdx: number) => {
    const msg = messages.find((m) => m.id === msgId);
    const task = msg?.proposedTasks?.[taskIdx];
    if (!task) return;

    await confirmTasksMutation.mutateAsync([
      {
        title: task.title,
        linkedType: task.linkedType,
        linkedId: task.linkedId,
        linkedLabel: task.linkedLabel,
        owner: task.owner,
        priority: task.priority,
        deadline: task.deadline,
      },
    ]);

    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msgId || !m.proposedTasks) return m;
        return {
          ...m,
          proposedTasks: m.proposedTasks.map((t, idx) =>
            idx === taskIdx ? { ...t, status: 'confirmed' } : t
          ),
        };
      })
    );
  };

  const handleDismissProposal = (msgId: string, taskIdx: number) => {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msgId || !m.proposedTasks) return m;
        return {
          ...m,
          proposedTasks: m.proposedTasks.map((t, idx) =>
            idx === taskIdx ? { ...t, status: 'dismissed' } : t
          ),
        };
      })
    );
  };

  const isLead = identity.role === 'Sponsorship Lead';

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px]" />
        <Dialog.Content className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-lg border-l border-white/[0.08] bg-[#14171F] flex flex-col shadow-2xl focus:outline-none">
          {/* Header */}
          <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between gap-3">
            <div>
              <Dialog.Title className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-blue-400" />
                Sponsorship AI Copilot
              </Dialog.Title>
              <Dialog.Description className="text-xs text-slate-400 mt-0.5">
                Reads live pipeline &amp; analytics · Proposed tasks require Lead approval
              </Dialog.Description>
            </div>
            <div className="flex items-center gap-1.5">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setLastError(null);
                  }}
                  title="Clear conversation"
                  className="rounded p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-slate-200"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              <Dialog.Close className="rounded p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-slate-200">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.length === 0 && (
              <div className="space-y-4">
                <p className="text-xs text-slate-400 leading-relaxed">
                  Ask specific questions naming a campaign, stage, or scenario. Every answer cites live figures from the current database and flags missing data instead of guessing.
                </p>
                <div className="space-y-2">
                  <p className="text-[11px] font-medium text-slate-400">SOP Test &amp; Review Prompts</p>
                  {SAMPLE_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => sendQuestion(q)}
                      className="w-full text-left rounded-md border border-white/[0.08] bg-[#181C25] px-3 py-2 text-xs text-slate-200 hover:border-blue-500/40 hover:bg-white/[0.04] transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`space-y-2.5 ${
                  msg.role === 'user' ? 'flex flex-col items-end' : ''
                }`}
              >
                {msg.role === 'user' ? (
                  <div className="max-w-[85%] rounded-lg bg-blue-600/20 border border-blue-500/30 px-3.5 py-2 text-xs text-slate-100">
                    {msg.text}
                  </div>
                ) : (
                  <div className="rounded-lg border border-white/[0.07] bg-[#181C25] p-4 space-y-3 text-xs">
                    <div className="text-slate-200 leading-relaxed whitespace-pre-wrap">
                      {msg.text}
                    </div>

                    {msg.citedMetrics && msg.citedMetrics.length > 0 && (
                      <div className="pt-2 border-t border-white/[0.06] text-[11px] text-slate-400 font-mono-num">
                        Cited: {msg.citedMetrics.join(' · ')}
                      </div>
                    )}

                    {msg.dataGaps && msg.dataGaps.length > 0 && (
                      <div className="rounded border border-amber-500/25 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
                        <span className="font-semibold">Data Gap Detected:</span>{' '}
                        {msg.dataGaps.join(' · ')}
                      </div>
                    )}

                    {/* Proposed Tasks (SOP Section 10.4 & Appendix G.4) */}
                    {msg.proposedTasks && msg.proposedTasks.length > 0 && (
                      <div className="pt-2 border-t border-white/[0.06] space-y-2.5">
                        <div className="text-[11px] font-semibold text-slate-300">
                          Proposed Tasks (Not created until confirmed)
                        </div>
                        {msg.proposedTasks.map((task, idx) => (
                          <div
                            key={idx}
                            className="rounded-md border border-white/[0.09] bg-[#0F1116] p-3 space-y-2"
                          >
                            {task.status === 'confirmed' ? (
                              <div className="flex items-center gap-1.5 text-emerald-400 font-medium">
                                <Check className="h-3.5 w-3.5" />
                                Created: {task.title} ({task.owner}, {task.priority})
                              </div>
                            ) : task.status === 'dismissed' ? (
                              <div className="text-slate-500 line-through">{task.title}</div>
                            ) : (
                              <>
                                <input
                                  value={task.title}
                                  onChange={(e) =>
                                    updateProposalField(msg.id, idx, { title: e.target.value })
                                  }
                                  className="w-full rounded border border-white/[0.08] bg-[#161922] px-2.5 py-1.5 text-xs text-slate-100"
                                />
                                <div className="text-[11px] text-slate-400">
                                  Linked: {task.linkedLabel} · {task.rationale}
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                  <select
                                    value={task.owner}
                                    onChange={(e) =>
                                      updateProposalField(msg.id, idx, { owner: e.target.value })
                                    }
                                    className="rounded border border-white/[0.08] bg-[#161922] px-2 py-1 text-[11px] text-slate-200"
                                  >
                                    {OUTREACH_OWNERS.concat(['Vikram']).map((o) => (
                                      <option key={o} value={o}>{o}</option>
                                    ))}
                                  </select>
                                  <select
                                    value={task.priority}
                                    onChange={(e) =>
                                      updateProposalField(msg.id, idx, {
                                        priority: e.target.value as 'P1' | 'P2' | 'P3',
                                      })
                                    }
                                    className="rounded border border-white/[0.08] bg-[#161922] px-2 py-1 text-[11px] text-slate-200"
                                  >
                                    <option value="P1">P1</option>
                                    <option value="P2">P2</option>
                                    <option value="P3">P3</option>
                                  </select>
                                  <input
                                    type="date"
                                    value={task.deadline}
                                    onChange={(e) =>
                                      updateProposalField(msg.id, idx, { deadline: e.target.value })
                                    }
                                    className="rounded border border-white/[0.08] bg-[#161922] px-2 py-1 text-[11px] font-mono-num text-slate-200"
                                  />
                                </div>
                                <div className="flex items-center justify-end gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => handleDismissProposal(msg.id, idx)}
                                    className="rounded border border-white/[0.08] px-2.5 py-1 text-[11px] text-slate-400 hover:text-slate-200"
                                  >
                                    Dismiss
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!isLead || confirmTasksMutation.isPending}
                                    onClick={() => handleConfirmProposal(msg.id, idx)}
                                    title={
                                      !isLead
                                        ? 'Only Sponsorship Lead can approve Copilot tasks'
                                        : undefined
                                    }
                                    className="rounded bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-500 disabled:opacity-40"
                                  >
                                    Confirm &amp; Create
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {msg.asOf && (
                      <div className="text-[10px] font-mono-num text-slate-500">
                        Live snapshot as of {msg.asOf.replace('T', ' ').slice(0, 16)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

            {askMutation.isPending && (
              <div className="rounded-lg border border-white/[0.07] bg-[#181C25] p-4 text-xs text-slate-400 animate-pulse">
                Analyzing live pipeline, funnel conversions, and cash forecast...
              </div>
            )}

            {lastError && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-medium">Copilot Error</div>
                  <div className="mt-0.5 text-rose-300">{lastError}</div>
                </div>
              </div>
            )}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion(input);
            }}
            className="p-4 border-t border-white/[0.07] bg-[#11141B] flex items-center gap-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about campaigns, cash gap, deals, or what-if..."
              className="flex-1 rounded-md border border-white/[0.1] bg-[#0F1116] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || askMutation.isPending}
              className="inline-flex items-center justify-center rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
