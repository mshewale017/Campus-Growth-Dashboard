import { z } from 'zod';

export type UserRole =
  | 'Sponsorship Lead'
  | 'Finance Lead'
  | 'Outreach Member'
  | 'Data Owner';

export interface UserIdentity {
  name: string;
  role: UserRole;
  initials: string;
}

export const DEAL_STAGES = [
  'Prospect',
  'Conversation',
  'Proposal',
  'Signed',
  'Paid',
] as const;

export type DealStage = (typeof DEAL_STAGES)[number];

export type DealStatus = 'Open' | 'Won' | 'Lost';

export const LOST_REASONS = [
  'budget',
  'timing',
  'no_response',
  'competitor',
  'brand_fit',
] as const;

export type LostReason = (typeof LOST_REASONS)[number];

export const PACKAGE_TIERS = [
  'Title',
  'Platinum',
  'Gold',
  'Silver',
  'In-Kind Hybrid',
] as const;

export type PackageTier = (typeof PACKAGE_TIERS)[number];

export type CampaignDecision = 'Scale' | 'Change' | 'Stop' | 'Pending';

export type TaskPriority = 'P1' | 'P2' | 'P3';

export const TASK_STATUSES = [
  'Not started',
  'In progress',
  'Blocked',
  'Done',
  'Cancelled',
] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];

export type RagStatus = 'green' | 'amber' | 'red';

export type ForecastScenario = 'base' | 'downside' | 'upside';

export interface Sponsor {
  id: string;
  name: string;
  category: string;
  city: string;
  sizeBand: 'Enterprise' | 'Mid-Market' | 'Growth' | 'Local';
  contactName: string;
  sourceCampaignId: string;
  selectionScore: number;
  status: 'Active' | 'Lost' | 'Converted';
}

export interface Deal {
  id: string;
  sponsorId: string;
  sponsorName: string;
  category: string;
  contactName: string;
  campaignId: string;
  owner: string;
  stage: DealStage;
  status: DealStatus;
  quotedAmount: number;
  committedAmount: number;
  packageTier: PackageTier;
  cashSharePct: number;
  inKindSharePct: number;
  expectedPaymentDate: string;
  firstContactDate: string;
  conversationDate?: string;
  conversationSummary?: string;
  proposalSentDate?: string;
  signedDate?: string;
  documentRef?: string;
  invoiceSentDate?: string;
  lastFollowedUpDate?: string;
  lostReason?: LostReason;
  nextAction: string;
  nextActionOwner: string;
  nextActionDeadline: string;
  lastActivityDate: string;
  notes?: string;
  overlapFlag?: boolean;
  updatedAt: string;
}

export interface Interaction {
  id: string;
  dealId: string;
  date: string;
  type: 'email' | 'call' | 'meeting';
  summary: string;
  nextAction: string;
  loggedBy: string;
}

export interface Payment {
  id: string;
  dealId: string;
  amount: number;
  dateReceived: string;
  reference: string;
  verifiedBy: string;
}

export interface Campaign {
  id: string;
  name: string;
  hypothesis: string;
  segment: string;
  owner: string;
  budget: number;
  startDate: string;
  endDate: string;
  status: 'Active' | 'Paused' | 'Stopped';
  decision: CampaignDecision;
  decisionReason: string;
  criticalVariable: string;
  biggestRisk: string;
  leadingIndicator: string;
  minSample: number;
  prospectsIdentified: number;
  prospectsContacted: number;
  planContactToConvPct: number;
  planConvToPropPct: number;
  planPropToSignedPct: number;
}

export interface SpendEntry {
  id: string;
  campaignId: string;
  amount: number;
  date: string;
  category: 'Outreach Tools' | 'Collateral' | 'Events' | 'Travel' | 'Ads';
  note: string;
}

export interface TaskItem {
  id: string;
  title: string;
  linkedType: 'deal' | 'campaign' | 'general';
  linkedId: string;
  linkedLabel: string;
  owner: string;
  priority: TaskPriority;
  status: TaskStatus;
  blockedBy?: string;
  blockedReason?: string;
  deadline: string;
  createdBy: 'person' | 'copilot';
  confirmedBy?: string;
  completedAt?: string;
  createdAt: string;
}

export interface WeeklyPlanRow {
  week: number;
  plannedDealsSigned: number;
  plannedSignedValue: number;
  plannedCashCollected: number;
  actualCashCollected: number | null;
  actualSignedValue: number | null;
}

export interface TargetConfig {
  activeTargetMode: 'base' | 'stretch';
  baseCashTarget: number;
  stretchCashTarget: number;
  currentWeek: number;
  festivalDate: string;
  consecutiveReviewsBelowBase: number;
  weeklyPlan: WeeklyPlanRow[];
}

export interface ChangeLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  actorRole: UserRole;
  entityType: 'deal' | 'payment' | 'campaign' | 'task' | 'target' | 'spend' | 'system';
  entityId: string;
  action: string;
  summary: string;
  reason?: string;
}

export interface DatabaseState {
  version: string;
  lastUpdatedAt: string;
  sponsors: Sponsor[];
  deals: Deal[];
  interactions: Interaction[];
  payments: Payment[];
  campaigns: Campaign[];
  spend: SpendEntry[];
  tasks: TaskItem[];
  target: TargetConfig;
  changeLog: ChangeLogEntry[];
}

// Computed Analytics Types
export interface FunnelStageMetric {
  stage: string;
  count: number;
  valueCash: number;
  conversionPct: number | null;
  planConversionPct: number | null;
  vsPlanRatio: number | null;
  rag: RagStatus;
  isBottleneck: boolean;
}

export interface CampaignAnalytics {
  campaign: Campaign;
  prospectsContacted: number;
  conversations: number;
  proposals: number;
  signed: number;
  paid: number;
  lost: number;
  contactToConvPct: number;
  convToPropPct: number;
  propToSignedPct: number;
  signedCashValue: number;
  cashCollected: number;
  avgDealSize: number;
  avgDaysToClose: number | null;
  spendToDate: number;
  costPerRupeeCollected: number | null;
  returnMultiple: number | null;
  avgCashSharePct: number;
  sampleReached: boolean;
  recommendedSignal: CampaignDecision;
  signalReason: string;
  rag: RagStatus;
}

export interface CollectionAlert {
  dealId: string;
  sponsorName: string;
  owner: string;
  committedCash: number;
  paidCash: number;
  outstandingCash: number;
  signedDate: string;
  expectedPaymentDate: string;
  daysSinceSigned: number;
  daysSinceInvoice: number | null;
  urgency: 'invoice_due' | 'followup_7d' | 'followup_14d' | 'escalate_21d' | 'high_risk_30d' | 'on_track';
  excludedFromBaseForecast: boolean;
  ruleLabel: string;
}

export interface DataQualityIssue {
  id: string;
  severity: 'red' | 'amber';
  category: 'missing_evidence' | 'stale_deal' | 'overdue_task' | 'blocked_task' | 'overlap' | 'unpaid_risk';
  entityType: 'deal' | 'task';
  entityId: string;
  title: string;
  detail: string;
  owner: string;
}

export interface DashboardAnalytics {
  asOf: string;
  daysToFestival: number;
  activeTarget: number;
  baseTarget: number;
  stretchTarget: number;
  cashCollected: number;
  signedCashValue: number;
  outstandingReceivables: number;
  pipelineCashValue: number;
  weightedPipelineCash: number;
  projectedCashBase: number;
  projectedCashDownside: number;
  projectedCashUpside: number;
  gapToActiveTarget: number;
  gapToBaseTarget: number;
  gapToStretchTarget: number;
  requiredWeeklyRunRate: number;
  coverageRatio: number;
  avgDealSize: number;
  medianDealSize: number;
  dealConcentrationPct: number;
  largestSignedSponsor: string | null;
  totalSpend: number;
  costPerRupeeCollected: number | null;
  returnMultiple: number | null;
  avgSalesCycleDays: number | null;
  avgDaysToCollect: number | null;
  weekPlanCash: number;
  cumulativeCashVsPlanPct: number;
  projectedVsTargetPct: number;
  recoveryPlanTriggered: boolean;
  redFlagCount: number;
  ragFlags: {
    cumulativeCashVsPlan: RagStatus;
    projectedVsTarget: RagStatus;
    coverageRatio: RagStatus;
    avgDaysToCollect: RagStatus;
    staleDealShare: RagStatus;
    overdueTaskShare: RagStatus;
    evidenceCompleteness: RagStatus;
    dealConcentration: RagStatus;
    costPerRupee: RagStatus;
  };
  funnel: FunnelStageMetric[];
  bottleneckStage: string;
  campaigns: CampaignAnalytics[];
  collections: CollectionAlert[];
  dataQuality: {
    evidenceCompletenessPct: number;
    staleDealSharePct: number;
    overdueTaskSharePct: number;
    taskCompletionRatePct: number;
    followUpSlaPct: number;
    issues: DataQualityIssue[];
  };
}

// Zod Schemas for Validation (Client & Server)
export const DealFormSchema = z
  .object({
    id: z.string().optional(),
    sponsorName: z.string().min(2, 'Sponsor name must be at least 2 characters'),
    category: z.string().min(2, 'Category is required'),
    contactName: z.string().min(2, 'Primary contact name is required'),
    campaignId: z.string().min(1, 'Campaign is required'),
    owner: z.string().min(1, 'Owner is required'),
    stage: z.enum(DEAL_STAGES),
    status: z.enum(['Open', 'Won', 'Lost']),
    quotedAmount: z.coerce.number().min(0, 'Quoted amount cannot be negative'),
    committedAmount: z.coerce.number().min(0, 'Committed amount cannot be negative'),
    packageTier: z.enum(PACKAGE_TIERS),
    cashSharePct: z.coerce.number().min(0).max(100),
    inKindSharePct: z.coerce.number().min(0).max(100),
    expectedPaymentDate: z.string().min(1, 'Expected payment date is required'),
    firstContactDate: z.string().min(1, 'First contact date is required'),
    conversationDate: z.string().optional(),
    conversationSummary: z.string().optional(),
    proposalSentDate: z.string().optional(),
    signedDate: z.string().optional(),
    documentRef: z.string().optional(),
    invoiceSentDate: z.string().optional(),
    lostReason: z.enum(LOST_REASONS).optional().or(z.literal('')),
    nextAction: z.string().optional(),
    nextActionOwner: z.string().optional(),
    nextActionDeadline: z.string().optional(),
    notes: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (Math.round(data.cashSharePct + data.inKindSharePct) !== 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Cash share and In-kind share must add up to 100%',
        path: ['cashSharePct'],
      });
    }

    const stageIdx = DEAL_STAGES.indexOf(data.stage);

    if (data.status !== 'Lost' && stageIdx >= 1) {
      if (!data.conversationDate?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Conversation date is required for Conversation stage or beyond',
          path: ['conversationDate'],
        });
      }
      if (!data.conversationSummary?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Interaction summary is required for Conversation stage or beyond',
          path: ['conversationSummary'],
        });
      }
    }

    if (data.status !== 'Lost' && stageIdx >= 2) {
      if (!data.proposalSentDate?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Proposal sent date is required for Proposal stage or beyond',
          path: ['proposalSentDate'],
        });
      }
      if (!data.quotedAmount || data.quotedAmount <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Quoted amount must be > 0 for Proposal stage',
          path: ['quotedAmount'],
        });
      }
    }

    if (data.status !== 'Lost' && stageIdx >= 3) {
      if (!data.committedAmount || data.committedAmount <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Committed amount > 0 is required to move to Signed',
          path: ['committedAmount'],
        });
      }
      if (!data.documentRef?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Agreement / LOI / Email reference is required for Signed deals',
          path: ['documentRef'],
        });
      }
      if (!data.signedDate?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Signed date is required for Signed deals',
          path: ['signedDate'],
        });
      }
    }

    if (data.status === 'Open') {
      if (!data.nextAction?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Every open deal requires a logged next action',
          path: ['nextAction'],
        });
      }
      if (!data.nextActionOwner?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Next action owner is required',
          path: ['nextActionOwner'],
        });
      }
      if (!data.nextActionDeadline?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Next action deadline is required',
          path: ['nextActionDeadline'],
        });
      }
    }

    if (data.status === 'Lost' && !data.lostReason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Lost deals require a reason code (SOP F.2)',
        path: ['lostReason'],
      });
    }

    // Chronological date check
    if (data.conversationDate && data.proposalSentDate && data.proposalSentDate < data.conversationDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Proposal date cannot precede conversation date',
        path: ['proposalSentDate'],
      });
    }
    if (data.proposalSentDate && data.signedDate && data.signedDate < data.proposalSentDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Signed date cannot precede proposal sent date',
        path: ['signedDate'],
      });
    }
  });

export type DealFormValues = z.infer<typeof DealFormSchema>;

export const PaymentFormSchema = z.object({
  dealId: z.string().min(1),
  amount: z.coerce.number().positive('Payment amount must be positive'),
  dateReceived: z.string().min(1, 'Payment date is required'),
  reference: z.string().min(3, 'Bank / UTR / Payment reference is required'),
  verifiedBy: z.string().min(2, 'Verifier name is required'),
});

export const TaskFormSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(3, 'Task title is required'),
  linkedType: z.enum(['deal', 'campaign', 'general']),
  linkedId: z.string().default(''),
  linkedLabel: z.string().default('General'),
  owner: z.string().min(1, 'Owner is required'),
  priority: z.enum(['P1', 'P2', 'P3']),
  status: z.enum(TASK_STATUSES),
  blockedBy: z.string().optional(),
  blockedReason: z.string().optional(),
  deadline: z.string().min(1, 'Deadline is required'),
  createdBy: z.enum(['person', 'copilot']).default('person'),
  confirmedBy: z.string().optional(),
}).superRefine((data, ctx) => {
  if (data.status === 'Blocked' && !data.blockedBy?.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Blocked tasks require a named person who can unblock it',
      path: ['blockedBy'],
    });
  }
});

export const CampaignDecisionSchema = z.object({
  decision: z.enum(['Scale', 'Change', 'Stop', 'Pending']),
  decisionReason: z.string().min(5, 'Provide a clear 1-line decision reason'),
  status: z.enum(['Active', 'Paused', 'Stopped']).optional(),
});

export const SpendFormSchema = z.object({
  campaignId: z.string().min(1, 'Campaign is required'),
  amount: z.coerce.number().positive('Spend amount must be positive'),
  date: z.string().min(1, 'Date is required'),
  category: z.enum(['Outreach Tools', 'Collateral', 'Events', 'Travel', 'Ads']),
  note: z.string().min(2, 'Expense note is required'),
});
