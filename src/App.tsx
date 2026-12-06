import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import * as Popover from '@radix-ui/react-popover';
import {
  AlertTriangle,
  BarChart3,
  CheckSquare,
  ChevronDown,
  FlaskConical,
  LayoutDashboard,
  Menu,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { Deal, DealFormValues, UserIdentity } from './shared/types';
import {
  TEAM_IDENTITIES,
  useBulkDealAction,
  useCreateDeal,
  useCreateTask,
  useDashboardData,
  useLogSpend,
  useRestoreBaseline,
  useUpdateCampaignDecision,
  useUpdateDeal,
  useUpdateTarget,
  useUpdateTask,
  useVerifyPayment,
} from './lib/api';
import { formatINR } from './shared/analytics';
import { OverviewView } from './components/views/OverviewView';
import { FunnelView } from './components/views/FunnelView';
import { CampaignsView } from './components/views/CampaignsView';
import { CollectionsView } from './components/views/CollectionsView';
import { TasksView } from './components/views/TasksView';
import { GovernanceView } from './components/views/GovernanceView';
import { DealFormModal } from './components/modals/DealFormModal';
import { PaymentModal } from './components/modals/PaymentModal';
import { TaskModal } from './components/modals/TaskModal';
import { CopilotDrawer } from './components/CopilotDrawer';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: true,
    },
  },
});

type NavTab = 'overview' | 'funnel' | 'campaigns' | 'collections' | 'tasks' | 'governance';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  group: 'Core' | 'Governance';
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', group: 'Core', icon: LayoutDashboard },
  { id: 'funnel', label: 'Funnel & Bottlenecks', group: 'Core', icon: BarChart3 },
  { id: 'campaigns', label: 'Campaigns', group: 'Core', icon: FlaskConical },
  { id: 'collections', label: 'Collections & Cash', group: 'Core', icon: Wallet },
  { id: 'tasks', label: 'Tasks', group: 'Core', icon: CheckSquare },
  { id: 'governance', label: 'Data Quality & Log', group: 'Governance', icon: ShieldCheck },
];

function DashboardShell() {
  const [identity, setIdentity] = useState<UserIdentity>(TEAM_IDENTITIES[0]);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Modals & Drawers
  const [dealModalOpen, setDealModalOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState<Deal | null>(null);
  const [paymentDeal, setPaymentDeal] = useState<Deal | null>(null);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [copilotSeedPrompt, setCopilotSeedPrompt] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch, isFetching } = useDashboardData(identity);

  const createDealMutation = useCreateDeal(identity);
  const updateDealMutation = useUpdateDeal(identity);
  const bulkDealMutation = useBulkDealAction(identity);
  const verifyPaymentMutation = useVerifyPayment(identity);
  const campaignDecisionMutation = useUpdateCampaignDecision(identity);
  const spendMutation = useLogSpend(identity);
  const createTaskMutation = useCreateTask(identity);
  const updateTaskMutation = useUpdateTask(identity);
  const updateTargetMutation = useUpdateTarget(identity);
  const restoreMutation = useRestoreBaseline(identity);

  const handleOpenNewDeal = () => {
    setEditingDeal(null);
    setDealModalOpen(true);
  };

  const handleEditDeal = (deal: Deal) => {
    setEditingDeal(deal);
    setDealModalOpen(true);
  };

  const handleSubmitDeal = async (values: DealFormValues, isEdit: boolean) => {
    if (isEdit && editingDeal) {
      await updateDealMutation.mutateAsync({ id: editingDeal.id, payload: values });
    } else {
      await createDealMutation.mutateAsync(values);
    }
  };

  const handleOpenCopilotWithPrompt = (prompt: string) => {
    setCopilotSeedPrompt(prompt);
    setCopilotOpen(true);
  };

  const currentTabMeta = NAV_ITEMS.find((i) => i.id === activeTab)!;

  const state = data?.state;
  const analytics = data?.analytics;

  const totalAlerts =
    (analytics?.dataQuality.issues.length ?? 0) +
    (analytics?.collections.filter(
      (c) => c.urgency === 'escalate_21d' || c.urgency === 'high_risk_30d' || c.urgency === 'invoice_due'
    ).length ?? 0);

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between">
      <div>
        {/* Quiet Wordmark */}
        <div className="px-5 py-4 border-b border-white/[0.06]">
          <div className="text-sm font-semibold text-slate-100 tracking-tight whitespace-nowrap">
            RISA Growth Center
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 whitespace-nowrap">
            Festival Sponsorship Ops
          </div>
        </div>

        {/* Grouped Quiet Navigation */}
        <nav className="px-3 py-4 space-y-5" aria-label="Primary Navigation">
          {(['Core', 'Governance'] as const).map((group) => (
            <div key={group} className="space-y-1">
              <div className="px-2.5 pb-1 text-[11px] font-medium text-slate-500">
                {group}
              </div>
              {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white/[0.07] text-slate-100'
                        : 'text-slate-400 hover:bg-white/[0.03] hover:text-slate-200'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? 'text-blue-400' : 'text-slate-500'
                        }`}
                      />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'tasks' && state && (
                      <span className="font-mono-num text-[11px] text-slate-500">
                        {state.tasks.filter((t) => t.status !== 'Done' && t.status !== 'Cancelled').length}
                      </span>
                    )}
                    {item.id === 'governance' && analytics && analytics.dataQuality.issues.length > 0 && (
                      <span className="font-mono-num text-[11px] text-amber-400">
                        {analytics.dataQuality.issues.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      {/* Bottom Utility: Role & Identity Switcher (Enforces Server-Side RBAC) */}
      <div className="p-3 border-t border-white/[0.06]">
        <Popover.Root>
          <Popover.Trigger asChild>
            <button
              type="button"
              className="w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left hover:bg-white/[0.04] transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-7 w-7 rounded bg-white/[0.08] text-slate-200 flex items-center justify-center text-[11px] font-mono-num font-semibold shrink-0">
                  {identity.initials}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-200 truncate">
                    {identity.name}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {identity.role}
                  </div>
                </div>
              </div>
              <ChevronDown className="h-3.5 w-3.5 text-slate-500 shrink-0" />
            </button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              side="top"
              align="start"
              sideOffset={8}
              className="z-50 w-64 rounded-lg border border-white/[0.1] bg-[#14171F] p-2 shadow-2xl"
            >
              <div className="px-2.5 py-1.5 text-[11px] font-medium text-slate-400 border-b border-white/[0.06] mb-1">
                Switch SOP Role (Server RBAC)
              </div>
              <div className="space-y-0.5 max-h-64 overflow-y-auto">
                {TEAM_IDENTITIES.map((member) => {
                  const selected = member.name === identity.name && member.role === identity.role;
                  return (
                    <button
                      key={`${member.role}-${member.name}`}
                      type="button"
                      onClick={() => setIdentity(member)}
                      className={`w-full flex items-center justify-between rounded px-2.5 py-1.5 text-left text-xs transition-colors ${
                        selected
                          ? 'bg-blue-600/20 text-blue-200'
                          : 'text-slate-300 hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className="truncate">{member.name}</span>
                      <span className="text-[10px] text-slate-500 shrink-0 ml-2">
                        {member.role.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0F1116] text-slate-100 flex">
      {/* Desktop Quiet Left Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 border-r border-white/[0.06] bg-[#12151C] sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-[#12151C] border-r border-white/[0.08] h-full">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="absolute right-3 top-3.5 p-1 text-slate-400 hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean 3-Zone Top Bar */}
        <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#0F1116]/95 backdrop-blur-sm px-5 sm:px-7 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden rounded p-1.5 text-slate-400 hover:bg-white/[0.06]"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="text-base font-semibold text-slate-100 truncate">
              {currentTabMeta.label}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Refresh Data Button */}
            <button
              type="button"
              onClick={() => refetch()}
              title="Refresh live data"
              className="rounded-md border border-white/[0.08] p-2 text-slate-400 hover:bg-white/[0.05] hover:text-slate-200 transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            </button>

            {/* Real Alerts Popover */}
            <Popover.Root>
              <Popover.Trigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/[0.05] whitespace-nowrap"
                >
                  <AlertTriangle
                    className={`h-3.5 w-3.5 ${
                      totalAlerts > 0 ? 'text-amber-400' : 'text-slate-400'
                    }`}
                  />
                  <span className="font-mono-num">{totalAlerts}</span>
                </button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  align="end"
                  sideOffset={8}
                  className="z-50 w-80 rounded-lg border border-white/[0.1] bg-[#14171F] p-4 shadow-2xl space-y-3"
                >
                  <div className="text-xs font-semibold text-slate-200">
                    Active SOP Alerts ({totalAlerts})
                  </div>
                  {analytics && analytics.collections.some((c) => c.urgency !== 'on_track') && (
                    <div className="space-y-1">
                      <div className="text-[11px] text-slate-400">Collection SLAs</div>
                      {analytics.collections
                        .filter((c) => c.urgency !== 'on_track')
                        .slice(0, 3)
                        .map((c) => (
                          <button
                            key={c.dealId}
                            type="button"
                            onClick={() => setActiveTab('collections')}
                            className="w-full text-left rounded bg-white/[0.03] hover:bg-white/[0.06] px-2.5 py-1.5 text-xs"
                          >
                            <div className="text-slate-200 font-medium">{c.sponsorName}</div>
                            <div className="text-[11px] text-amber-400">{c.ruleLabel}</div>
                          </button>
                        ))}
                    </div>
                  )}
                  {analytics && analytics.dataQuality.issues.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[11px] text-slate-400">Data Quality</div>
                      {analytics.dataQuality.issues.slice(0, 3).map((iss) => (
                        <button
                          key={iss.id}
                          type="button"
                          onClick={() => setActiveTab('governance')}
                          className="w-full text-left rounded bg-white/[0.03] hover:bg-white/[0.06] px-2.5 py-1.5 text-xs"
                        >
                          <div className="text-slate-200 truncate">{iss.title}</div>
                          <div className="text-[11px] text-slate-400 truncate">{iss.detail}</div>
                        </button>
                      ))}
                    </div>
                  )}
                  {totalAlerts === 0 && (
                    <p className="text-xs text-slate-400">No open SLA or data-quality alerts.</p>
                  )}
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>

            {/* AI Copilot Trigger */}
            <button
              type="button"
              onClick={() => setCopilotOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.1] bg-[#161922] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5 text-blue-400" />
              <span>Ask Copilot</span>
            </button>

            {/* Single Primary CTA */}
            <button
              type="button"
              onClick={handleOpenNewDeal}
              disabled={identity.role === 'Finance Lead'}
              title={
                identity.role === 'Finance Lead'
                  ? 'Finance Lead verifies payments; switch to Outreach or Lead to add deals'
                  : undefined
              }
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Deal</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-5 sm:px-7 py-6 max-w-[1440px] w-full mx-auto">
          {isError ? (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-6 text-center max-w-lg mx-auto mt-10">
              <p className="text-sm font-semibold text-rose-200">Unable to load dashboard data</p>
              <p className="text-xs text-rose-300 mt-1">
                {error instanceof Error ? error.message : 'An unexpected server error occurred.'}
              </p>
              <button
                type="button"
                onClick={() => refetch()}
                className="mt-4 rounded-md bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-500"
              >
                Retry Connection
              </button>
            </div>
          ) : isLoading || !state || !analytics ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-36 rounded-lg bg-[#161922] border border-white/[0.06]" />
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-28 rounded-lg bg-[#161922] border border-white/[0.06]" />
                ))}
              </div>
              <div className="h-72 rounded-lg bg-[#161922] border border-white/[0.06]" />
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewView
                  state={state}
                  analytics={analytics}
                  identity={identity}
                  isLoading={isLoading}
                  onToggleTargetMode={(mode) =>
                    updateTargetMutation.mutate({
                      activeTargetMode: mode,
                      reason: `Lead switched view to ${mode} case`,
                    })
                  }
                  onEditDeal={handleEditDeal}
                  onVerifyPayment={(d) => setPaymentDeal(d)}
                  onBulkAction={async (payload) => {
                    await bulkDealMutation.mutateAsync(payload);
                  }}
                  isBulkPending={bulkDealMutation.isPending}
                  onNavigateTab={(tab) => setActiveTab(tab as NavTab)}
                />
              )}

              {activeTab === 'funnel' && (
                <FunnelView
                  analytics={analytics}
                  deals={state.deals}
                  onEditDeal={handleEditDeal}
                  onAskCopilotPrompt={handleOpenCopilotWithPrompt}
                />
              )}

              {activeTab === 'campaigns' && (
                <CampaignsView
                  campaigns={analytics.campaigns}
                  identity={identity}
                  onRecordDecision={async (id, decision, decisionReason) => {
                    await campaignDecisionMutation.mutateAsync({
                      id,
                      decision,
                      decisionReason,
                    });
                  }}
                  onLogSpend={async (payload) => {
                    await spendMutation.mutateAsync(payload);
                  }}
                  isPending={campaignDecisionMutation.isPending || spendMutation.isPending}
                />
              )}

              {activeTab === 'collections' && (
                <CollectionsView
                  analytics={analytics}
                  deals={state.deals}
                  payments={state.payments}
                  identity={identity}
                  onVerifyPayment={(d) => setPaymentDeal(d)}
                  onLogFollowUp={async (dealId) => {
                    await bulkDealMutation.mutateAsync({
                      dealIds: [dealId],
                      action: 'log_followup',
                    });
                  }}
                />
              )}

              {activeTab === 'tasks' && (
                <TasksView
                  tasks={state.tasks}
                  identity={identity}
                  onCreateTaskOpen={() => setTaskModalOpen(true)}
                  onUpdateTask={async (id, payload) => {
                    await updateTaskMutation.mutateAsync({ id, payload });
                  }}
                />
              )}

              {activeTab === 'governance' && (
                <GovernanceView
                  state={state}
                  analytics={analytics}
                  identity={identity}
                  onEditDeal={handleEditDeal}
                  onRestoreBaseline={async () => {
                    await restoreMutation.mutateAsync();
                  }}
                  isRestorePending={restoreMutation.isPending}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Create / Edit Deal Modal */}
      {state && (
        <DealFormModal
          open={dealModalOpen}
          onOpenChange={setDealModalOpen}
          deal={editingDeal}
          campaigns={state.campaigns}
          defaultOwner={
            identity.role === 'Outreach Member' ? identity.name : 'Ananya'
          }
          onSubmitDeal={handleSubmitDeal}
          isPending={createDealMutation.isPending || updateDealMutation.isPending}
        />
      )}

      {/* Verify Payment Modal */}
      {paymentDeal && state && (
        <PaymentModal
          open={Boolean(paymentDeal)}
          onOpenChange={(o) => !o && setPaymentDeal(null)}
          dealId={paymentDeal.id}
          sponsorName={paymentDeal.sponsorName}
          outstandingCash={Math.max(
            0,
            paymentDeal.committedAmount * (paymentDeal.cashSharePct / 100) -
              state.payments
                .filter((p) => p.dealId === paymentDeal.id)
                .reduce((s, p) => s + p.amount, 0)
          )}
          verifierName={identity.name}
          onSubmitPayment={async (values) => {
            await verifyPaymentMutation.mutateAsync(values);
          }}
          isPending={verifyPaymentMutation.isPending}
        />
      )}

      {/* Create Task Modal */}
      {state && (
        <TaskModal
          open={taskModalOpen}
          onOpenChange={setTaskModalOpen}
          deals={state.deals}
          campaigns={state.campaigns}
          defaultOwner={
            identity.role === 'Outreach Member' ? identity.name : 'Ananya'
          }
          onSubmitTask={async (values) => {
            await createTaskMutation.mutateAsync({
              ...values,
              createdBy: 'person',
            });
          }}
          isPending={createTaskMutation.isPending}
        />
      )}

      {/* Embedded AI Copilot Slide-over */}
      <CopilotDrawer
        open={copilotOpen}
        onOpenChange={setCopilotOpen}
        identity={identity}
        seedPrompt={copilotSeedPrompt}
        onClearSeedPrompt={() => setCopilotSeedPrompt(null)}
      />

      {/* Suppress unused import warning on formatINR if needed */}
      <span className="sr-only">{formatINR(0)}</span>
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <DashboardShell />
      <Toaster
        theme="dark"
        position="bottom-right"
        toastOptions={{
          style: {
            background: '#161922',
            border: '1px solid rgba(255,255,255,0.1)',
            color: '#F1F5F9',
            fontSize: '12px',
          },
        }}
      />
    </QueryClientProvider>
  );
}
