import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  CampaignDecision,
  DashboardAnalytics,
  DatabaseState,
  DealFormValues,
  LostReason,
  TaskItem,
  UserIdentity,
} from '../shared/types';
import { computeDashboardAnalytics, formatLakh } from '../shared/analytics';

export interface DashboardResponse {
  state: DatabaseState;
  analytics: DashboardAnalytics;
}

export const TEAM_IDENTITIES: UserIdentity[] = [
  { name: 'Sponsorship Lead', role: 'Sponsorship Lead', initials: 'SL' },
  { name: 'Vikram (Finance Lead)', role: 'Finance Lead', initials: 'FL' },
  { name: 'Ananya', role: 'Outreach Member', initials: 'AN' },
  { name: 'Rohan', role: 'Outreach Member', initials: 'RO' },
  { name: 'Meera', role: 'Outreach Member', initials: 'ME' },
  { name: 'Kabir', role: 'Outreach Member', initials: 'KA' },
  { name: 'Priya', role: 'Outreach Member', initials: 'PR' },
  { name: 'Data Owner', role: 'Data Owner', initials: 'DO' },
];

export const OUTREACH_OWNERS = ['Ananya', 'Rohan', 'Meera', 'Kabir', 'Priya', 'Sponsorship Lead'];

async function apiFetch<T>(
  url: string,
  identity: UserIdentity,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'x-user-role': identity.role,
      'x-user-name': identity.name,
      ...(init?.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return body as T;
}

export const DASHBOARD_QUERY_KEY = ['dashboard-data'] as const;

export function useDashboardData(identity: UserIdentity) {
  return useQuery<DashboardResponse>({
    queryKey: DASHBOARD_QUERY_KEY,
    queryFn: () => apiFetch<DashboardResponse>('/api/dashboard', identity),
    staleTime: 15_000,
    refetchOnWindowFocus: true,
  });
}

export function useCreateDeal(identity: UserIdentity) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: DealFormValues) =>
      apiFetch<DashboardResponse>('/api/deals', identity, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (data, variables) => {
      queryClient.setQueryData(DASHBOARD_QUERY_KEY, {
        state: data.state,
        analytics: data.analytics,
      });
      toast.success(
        `Added ${variables.sponsorName} (${variables.stage}) · Projected cash ${formatLakh(data.analytics.projectedCashBase)}`
      );
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useUpdateDeal(identity: UserIdentity) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<DealFormValues> }) =>
      apiFetch<DashboardResponse>(`/api/deals/${id}`, identity, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onMutate: async ({ id, payload }) => {
      await queryClient.cancelQueries({ queryKey: DASHBOARD_QUERY_KEY });
      const prev = queryClient.getQueryData<DashboardResponse>(DASHBOARD_QUERY_KEY);
      if (prev) {
        const nextDeals = prev.state.deals.map((d) =>
          d.id === id
            ? {
                ...d,
                ...payload,
                quotedAmount: payload.quotedAmount ?? d.quotedAmount,
                committedAmount: payload.committedAmount ?? d.committedAmount,
                cashSharePct: payload.cashSharePct ?? d.cashSharePct,
                inKindSharePct: payload.inKindSharePct ?? d.inKindSharePct,
                lostReason:
                  payload.lostReason === '' ? undefined : payload.lostReason ?? d.lostReason,
              }
            : d
        );
        const nextState = { ...prev.state, deals: nextDeals };
        queryClient.setQueryData<DashboardResponse>(DASHBOARD_QUERY_KEY, {
          state: nextState,
          analytics: computeDashboardAnalytics(nextState),
        });
      }
      return { prev };
    },
    onError: (err: Error, _vars, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(DASHBOARD_QUERY_KEY, ctx.prev);
      }
      toast.error(err.message);
    },
    onSuccess: (data) => {
      queryClient.setQueryData(DASHBOARD_QUERY_KEY, {
        state: data.state,
        analytics: data.analytics,
      });
      toast.success(
        `Deal saved · Projected cash updated to ${formatLakh(data.analytics.projectedCashBase)}`
      );
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY });
    },
  });
}

export function useBulkDealAction(identity: UserIdentity) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      dealIds: string[];
      action: 'reassign_owner' | 'mark_lost' | 'log_followup';
      owner?: string;
      lostReason?: LostReason;
    }) =>
      apiFetch<DashboardResponse & { affected: number }>('/api/deals/bulk', identity, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (data, vars) => {
      queryClient.setQueryData(DASHBOARD_QUERY_KEY, {
        state: data.state,
        analytics: data.analytics,
      });
      toast.success(
        `Updated ${data.affected} deal(s) (${vars.action.replace('_', ' ')})`
      );
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useVerifyPayment(identity: UserIdentity) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      dealId: string;
      amount: number;
      dateReceived: string;
      reference: string;
      verifiedBy: string;
    }) =>
      apiFetch<DashboardResponse>('/api/payments', identity, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (data, vars) => {
      queryClient.setQueryData(DASHBOARD_QUERY_KEY, {
        state: data.state,
        analytics: data.analytics,
      });
      toast.success(
        `Payment verified (${formatLakh(vars.amount)}) · Cash collected now ${formatLakh(data.analytics.cashCollected)}`
      );
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useUpdateCampaignDecision(identity: UserIdentity) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      decision,
      decisionReason,
    }: {
      id: string;
      decision: CampaignDecision;
      decisionReason: string;
    }) =>
      apiFetch<DashboardResponse>(`/api/campaigns/${id}/decision`, identity, {
        method: 'PATCH',
        body: JSON.stringify({ decision, decisionReason }),
      }),
    onSuccess: (data, vars) => {
      queryClient.setQueryData(DASHBOARD_QUERY_KEY, {
        state: data.state,
        analytics: data.analytics,
      });
      toast.success(`Recorded "${vars.decision}" decision in change log`);
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useLogSpend(identity: UserIdentity) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      campaignId: string;
      amount: number;
      date: string;
      category: 'Outreach Tools' | 'Collateral' | 'Events' | 'Travel' | 'Ads';
      note: string;
    }) =>
      apiFetch<DashboardResponse>('/api/spend', identity, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(DASHBOARD_QUERY_KEY, {
        state: data.state,
        analytics: data.analytics,
      });
      toast.success('Campaign expense logged');
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useCreateTask(identity: UserIdentity) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Omit<TaskItem, 'id' | 'createdAt' | 'completedAt'>) =>
      apiFetch<DashboardResponse>('/api/tasks', identity, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (data, vars) => {
      queryClient.setQueryData(DASHBOARD_QUERY_KEY, {
        state: data.state,
        analytics: data.analytics,
      });
      toast.success(`Task created for ${vars.owner} (due ${vars.deadline})`);
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useUpdateTask(identity: UserIdentity) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<TaskItem> }) =>
      apiFetch<DashboardResponse>(`/api/tasks/${id}`, identity, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onMutate: async ({ id, payload }) => {
      await queryClient.cancelQueries({ queryKey: DASHBOARD_QUERY_KEY });
      const prev = queryClient.getQueryData<DashboardResponse>(DASHBOARD_QUERY_KEY);
      if (prev) {
        const nextTasks = prev.state.tasks.map((t) =>
          t.id === id ? { ...t, ...payload } : t
        );
        const nextState = { ...prev.state, tasks: nextTasks };
        queryClient.setQueryData<DashboardResponse>(DASHBOARD_QUERY_KEY, {
          state: nextState,
          analytics: computeDashboardAnalytics(nextState),
        });
      }
      return { prev };
    },
    onError: (err: Error, _vars, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(DASHBOARD_QUERY_KEY, ctx.prev);
      }
      toast.error(err.message);
    },
    onSuccess: (data) => {
      queryClient.setQueryData(DASHBOARD_QUERY_KEY, {
        state: data.state,
        analytics: data.analytics,
      });
      toast.success('Task updated');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY });
    },
  });
}

export function useConfirmCopilotTasks(identity: UserIdentity) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      tasks: Array<{
        title: string;
        linkedType: 'deal' | 'campaign' | 'general';
        linkedId: string;
        linkedLabel: string;
        owner: string;
        priority: 'P1' | 'P2' | 'P3';
        deadline: string;
      }>
    ) =>
      apiFetch<DashboardResponse>('/api/tasks/confirm-copilot', identity, {
        method: 'POST',
        body: JSON.stringify({ tasks }),
      }),
    onSuccess: (data, vars) => {
      queryClient.setQueryData(DASHBOARD_QUERY_KEY, {
        state: data.state,
        analytics: data.analytics,
      });
      toast.success(`Approved & created ${vars.length} task(s) from AI Copilot`);
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useUpdateTarget(identity: UserIdentity) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      activeTargetMode?: 'base' | 'stretch';
      baseCashTarget?: number;
      stretchCashTarget?: number;
      reason?: string;
    }) =>
      apiFetch<DashboardResponse>('/api/target', identity, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(DASHBOARD_QUERY_KEY, {
        state: data.state,
        analytics: data.analytics,
      });
      toast.success(
        `Switched target to ${data.state.target.activeTargetMode === 'stretch' ? 'Stretch (₹30.0L)' : 'Base Case (₹20.0L)'}`
      );
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useRestoreBaseline(identity: UserIdentity) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<DashboardResponse>('/api/baseline/restore', identity, {
        method: 'POST',
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(DASHBOARD_QUERY_KEY, {
        state: data.state,
        analytics: data.analytics,
      });
      toast.success('Restored working database from read-only baseline');
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export interface CopilotProposal {
  title: string;
  linkedType: 'deal' | 'campaign' | 'general';
  linkedId: string;
  linkedLabel: string;
  owner: string;
  priority: 'P1' | 'P2' | 'P3';
  deadline: string;
  rationale: string;
}

export interface CopilotResponse {
  asOf: string;
  answer: string;
  citedMetrics: string[];
  dataGaps: string[];
  proposedTasks: CopilotProposal[];
}

export function useAskCopilot(identity: UserIdentity) {
  return useMutation({
    mutationFn: (payload: {
      question: string;
      history: Array<{ role: 'user' | 'assistant'; text: string }>;
    }) =>
      apiFetch<CopilotResponse>('/api/copilot/chat', identity, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  });
}
