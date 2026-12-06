import {
  CampaignAnalytics,
  CampaignDecision,
  CollectionAlert,
  DashboardAnalytics,
  DataQualityIssue,
  DatabaseState,
  Deal,
  DEAL_STAGES,
  FunnelStageMetric,
  RagStatus,
} from './types';

export function formatINR(amount: number): string {
  const rounded = Math.round(amount);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(rounded);
}

export function formatLakh(amount: number): string {
  const lakhs = amount / 100000;
  if (Math.abs(lakhs) < 0.1 && amount !== 0) {
    return formatINR(amount);
  }
  return `₹${lakhs.toFixed(1)}L`;
}

export function daysBetween(startIso: string, endIso: string): number {
  const s = new Date(startIso.slice(0, 10) + 'T00:00:00Z').getTime();
  const e = new Date(endIso.slice(0, 10) + 'T00:00:00Z').getTime();
  return Math.round((e - s) / (1000 * 60 * 60 * 24));
}

export function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

// Appendix B.1 stage probabilities
export const STAGE_PROBABILITY: Record<Deal['stage'], number> = {
  Prospect: 0.028, // 25% * 50% * 25% * 90%
  Conversation: 0.1125, // 50% * 25% * 90%
  Proposal: 0.225, // 25% * 90%
  Signed: 0.9, // Collection rate
  Paid: 1.0,
};

export function getDealCashBaseAmount(deal: Deal): number {
  const raw =
    deal.stage === 'Signed' || deal.stage === 'Paid'
      ? deal.committedAmount
      : deal.quotedAmount;
  return raw * (deal.cashSharePct / 100);
}

export function checkDealEvidence(deal: Deal): { complete: boolean; missing: string[] } {
  const missing: string[] = [];
  const idx = DEAL_STAGES.indexOf(deal.stage);

  if (!deal.contactName?.trim() || !deal.category?.trim()) {
    missing.push('Contact & category');
  }
  if (deal.status !== 'Lost' && idx >= 1) {
    if (!deal.conversationDate?.trim()) missing.push('Conversation date');
    if (!deal.conversationSummary?.trim()) missing.push('Interaction summary');
  }
  if (deal.status !== 'Lost' && idx >= 2) {
    if (!deal.proposalSentDate?.trim()) missing.push('Proposal date');
    if (deal.quotedAmount <= 0) missing.push('Quoted amount');
  }
  if (deal.status !== 'Lost' && idx >= 3) {
    if (deal.committedAmount <= 0) missing.push('Committed amount');
    if (!deal.documentRef?.trim()) missing.push('Document/LOI ref');
    if (!deal.signedDate?.trim()) missing.push('Signed date');
  }
  if (deal.status === 'Open') {
    if (!deal.nextAction?.trim() || !deal.nextActionOwner?.trim() || !deal.nextActionDeadline?.trim()) {
      missing.push('Next action + owner + deadline');
    }
  }
  if (deal.status === 'Lost' && !deal.lostReason) {
    missing.push('Lost reason code');
  }

  return { complete: missing.length === 0, missing };
}

export function computeDashboardAnalytics(db: DatabaseState, todayIso = getTodayIso()): DashboardAnalytics {
  const { deals, payments, campaigns, spend, tasks, target } = db;

  const daysToFestival = Math.max(0, daysBetween(todayIso, target.festivalDate));
  const weeksRemaining = Math.max(1, daysToFestival / 7);

  // Payment totals by deal
  const paidByDeal = new Map<string, number>();
  for (const p of payments) {
    paidByDeal.set(p.dealId, (paidByDeal.get(p.dealId) ?? 0) + p.amount);
  }

  const totalCashCollected = payments.reduce((sum, p) => sum + p.amount, 0);

  // Signed deals (Signed or Paid, not Lost)
  const signedDeals = deals.filter(
    (d) => d.status !== 'Lost' && (d.stage === 'Signed' || d.stage === 'Paid')
  );

  let signedCashValue = 0;
  let largestSignedCash = 0;
  let largestSignedSponsor: string | null = null;

  for (const d of signedDeals) {
    const cashCommit = d.committedAmount * (d.cashSharePct / 100);
    signedCashValue += cashCommit;
    if (cashCommit > largestSignedCash) {
      largestSignedCash = cashCommit;
      largestSignedSponsor = d.sponsorName;
    }
  }

  const outstandingReceivables = Math.max(0, signedCashValue - totalCashCollected);

  // Deal concentration
  const dealConcentrationPct =
    signedCashValue > 0 ? (largestSignedCash / signedCashValue) * 100 : 0;

  // Avg & Median signed deal size
  const signedCashSizes = signedDeals
    .map((d) => d.committedAmount * (d.cashSharePct / 100))
    .sort((a, b) => a - b);
  const avgDealSize =
    signedCashSizes.length > 0
      ? signedCashSizes.reduce((a, b) => a + b, 0) / signedCashSizes.length
      : 0;
  const medianDealSize =
    signedCashSizes.length === 0
      ? 0
      : signedCashSizes.length % 2 === 1
      ? signedCashSizes[Math.floor(signedCashSizes.length / 2)]
      : (signedCashSizes[signedCashSizes.length / 2 - 1] +
          signedCashSizes[signedCashSizes.length / 2]) /
        2;

  // Open deals & Projection model (Appendix B.2)
  // Note: Paid deals are already in totalCashCollected.
  // Signed (unpaid) deals have remaining unpaid cash weighted at 90% unless unpaid within 30 days of festival!
  let pipelineCashValue = 0;
  let weightedPipelineCash = 0; // Open non-signed pipeline (Prospect/Conversation/Proposal)
  let expectedFromSignedUnpaid = 0;
  let weightedAllOpenDownside = 0;
  let weightedAllOpenUpside = 0;

  const collections: CollectionAlert[] = [];

  for (const d of deals) {
    if (d.status === 'Lost') continue;

    const paidForDeal = paidByDeal.get(d.id) ?? 0;

    if (d.stage === 'Signed') {
      const committedCash = d.committedAmount * (d.cashSharePct / 100);
      const unpaidCash = Math.max(0, committedCash - paidForDeal);
      const daysSinceSigned = d.signedDate ? daysBetween(d.signedDate, todayIso) : 0;
      const daysSinceInvoice = d.invoiceSentDate
        ? daysBetween(d.invoiceSentDate, todayIso)
        : null;

      // SOP Section 8 & B.2: Any signed deal still unpaid 30 days before festival is flagged high risk and removed from base-case forecast until paid
      const isWithin30DaysOfFestival = daysToFestival <= 30;
      const onTime = daysBetween(d.expectedPaymentDate, target.festivalDate) >= 3;

      let urgency: CollectionAlert['urgency'] = 'on_track';
      let ruleLabel = 'On schedule';
      if (isWithin30DaysOfFestival && unpaidCash > 0) {
        urgency = 'high_risk_30d';
        ruleLabel = 'High risk: unpaid ≤30d to festival (excluded from base)';
      } else if (daysSinceInvoice !== null && daysSinceInvoice >= 21) {
        urgency = 'escalate_21d';
        ruleLabel = `Escalate to Lead (${daysSinceInvoice}d overdue)`;
      } else if (daysSinceInvoice !== null && daysSinceInvoice >= 14) {
        urgency = 'followup_14d';
        ruleLabel = `Day 14 follow-up due (${daysSinceInvoice}d)`;
      } else if (daysSinceInvoice !== null && daysSinceInvoice >= 7) {
        urgency = 'followup_7d';
        ruleLabel = `Day 7 follow-up due (${daysSinceInvoice}d)`;
      } else if (!d.invoiceSentDate && daysSinceSigned >= 3) {
        urgency = 'invoice_due';
        ruleLabel = `Invoice SLA missed (${daysSinceSigned}d since sign)`;
      }

      const excludedFromBaseForecast = isWithin30DaysOfFestival && unpaidCash > 0;

      if (unpaidCash > 0) {
        collections.push({
          dealId: d.id,
          sponsorName: d.sponsorName,
          owner: d.owner,
          committedCash,
          paidCash: paidForDeal,
          outstandingCash: unpaidCash,
          signedDate: d.signedDate || d.lastActivityDate,
          expectedPaymentDate: d.expectedPaymentDate,
          daysSinceSigned,
          daysSinceInvoice,
          urgency,
          excludedFromBaseForecast,
          ruleLabel,
        });
      }

      const baseProb = excludedFromBaseForecast || !onTime ? 0 : STAGE_PROBABILITY.Signed;
      expectedFromSignedUnpaid += unpaidCash * baseProb;
      weightedAllOpenDownside += unpaidCash * (onTime ? STAGE_PROBABILITY.Signed * 0.75 : 0);
      weightedAllOpenUpside += unpaidCash * (onTime ? Math.min(1, STAGE_PROBABILITY.Signed * 1.2) : 0);
    } else if (d.stage === 'Proposal' || d.stage === 'Conversation' || d.stage === 'Prospect') {
      const cashPotential = d.quotedAmount * (d.cashSharePct / 100);
      const onTimeFactor = daysBetween(d.expectedPaymentDate, target.festivalDate) >= 3 ? 1 : 0;

      if (d.stage === 'Proposal' || d.stage === 'Conversation') {
        pipelineCashValue += cashPotential;
      }

      const baseProb = STAGE_PROBABILITY[d.stage];
      weightedPipelineCash += cashPotential * baseProb * onTimeFactor;
      weightedAllOpenDownside += cashPotential * (baseProb * 0.75) * onTimeFactor;
      weightedAllOpenUpside += cashPotential * Math.min(1, baseProb * 1.2) * onTimeFactor;
    }
  }

  collections.sort((a, b) => b.daysSinceSigned - a.daysSinceSigned);

  const projectedCashBase = Math.round(
    totalCashCollected + expectedFromSignedUnpaid + weightedPipelineCash
  );
  const projectedCashDownside = Math.round(
    totalCashCollected + weightedAllOpenDownside
  );
  const projectedCashUpside = Math.round(
    totalCashCollected + weightedAllOpenUpside
  );

  const baseTarget = target.baseCashTarget;
  const stretchTarget = target.stretchCashTarget;
  const activeTarget =
    target.activeTargetMode === 'stretch' ? stretchTarget : baseTarget;

  const gapToActiveTarget = activeTarget - projectedCashBase;
  const gapToBaseTarget = baseTarget - projectedCashBase;
  const gapToStretchTarget = stretchTarget - projectedCashBase;

  const requiredWeeklyRunRate = Math.max(
    0,
    (activeTarget - totalCashCollected) / weeksRemaining
  );

  const neededNewCash = Math.max(
    1,
    activeTarget - totalCashCollected - expectedFromSignedUnpaid
  );
  const coverageRatio =
    activeTarget - totalCashCollected - expectedFromSignedUnpaid <= 0
      ? 2.0
      : weightedPipelineCash / neededNewCash;

  // Efficiency metrics
  const totalSpend = spend.reduce((s, e) => s + e.amount, 0);
  const costPerRupeeCollected =
    totalCashCollected > 0 ? totalSpend / totalCashCollected : null;
  const returnMultiple = totalSpend > 0 ? totalCashCollected / totalSpend : null;

  // Avg sales cycle (first conversation to signing)
  const cycleDays = signedDeals
    .filter((d) => d.conversationDate && d.signedDate)
    .map((d) => Math.max(0, daysBetween(d.conversationDate!, d.signedDate!)));
  const avgSalesCycleDays =
    cycleDays.length > 0
      ? cycleDays.reduce((a, b) => a + b, 0) / cycleDays.length
      : null;

  // Avg days to collect (signedDate to payment dateReceived)
  const collectDays: number[] = [];
  for (const p of payments) {
    const deal = deals.find((d) => d.id === p.dealId);
    if (deal?.signedDate) {
      collectDays.push(Math.max(0, daysBetween(deal.signedDate, p.dateReceived)));
    }
  }
  const avgDaysToCollect =
    collectDays.length > 0
      ? collectDays.reduce((a, b) => a + b, 0) / collectDays.length
      : null;

  // Weekly plan check
  const currentWeekRow =
    target.weeklyPlan.find((w) => w.week === target.currentWeek) ??
    target.weeklyPlan[target.weeklyPlan.length - 1];
  const weekPlanCash = currentWeekRow?.plannedCashCollected ?? 640000;
  const cumulativeCashVsPlanPct =
    weekPlanCash > 0 ? (totalCashCollected / weekPlanCash) * 100 : 100;
  const projectedVsTargetPct =
    activeTarget > 0 ? (projectedCashBase / activeTarget) * 100 : 100;

  // Funnel Cohort Metrics (Appendix A.1 & A.2)
  // Using cumulative cohort progression: a deal in Paid has reached Prospect, Contacted, Conversation, Proposal, Signed, Paid.
  const totalProspectsContacted = campaigns.reduce(
    (s, c) => s + Math.max(c.prospectsContacted, 0),
    0
  );
  const reachedConversation = deals.filter(
    (d) => d.conversationDate || DEAL_STAGES.indexOf(d.stage) >= 1
  ).length;
  const reachedProposal = deals.filter(
    (d) => d.proposalSentDate || DEAL_STAGES.indexOf(d.stage) >= 2
  ).length;
  const reachedSigned = deals.filter(
    (d) =>
      (d.status !== 'Lost' && DEAL_STAGES.indexOf(d.stage) >= 3) ||
      Boolean(d.signedDate)
  ).length;
  const reachedPaid = deals.filter(
    (d) => d.status !== 'Lost' && d.stage === 'Paid'
  ).length;

  const contactToConv =
    totalProspectsContacted > 0
      ? (reachedConversation / totalProspectsContacted) * 100
      : 0;
  const convToProp =
    reachedConversation > 0 ? (reachedProposal / reachedConversation) * 100 : 0;
  const propToSigned =
    reachedProposal > 0 ? (reachedSigned / reachedProposal) * 100 : 0;
  const signedToCash =
    signedCashValue > 0 ? (totalCashCollected / signedCashValue) * 100 : 0;

  const rateRag = (actual: number, plan: number): RagStatus => {
    const ratio = plan > 0 ? actual / plan : 1;
    if (ratio >= 1.0) return 'green';
    if (ratio >= 0.7) return 'amber';
    return 'red';
  };

  const ratios = [
    { name: 'Contact → Conversation', ratio: contactToConv / 25 },
    { name: 'Conversation → Proposal', ratio: convToProp / 50 },
    { name: 'Proposal → Signed', ratio: propToSigned / 25 },
    { name: 'Signed → Cash', ratio: signedToCash / 90 },
  ];
  const worstRatio = ratios.reduce((min, cur) =>
    cur.ratio < min.ratio ? cur : min
  );

  const funnel: FunnelStageMetric[] = [
    {
      stage: 'Prospects Contacted',
      count: totalProspectsContacted,
      valueCash: totalProspectsContacted * 100000,
      conversionPct: null,
      planConversionPct: null,
      vsPlanRatio: null,
      rag: 'green',
      isBottleneck: false,
    },
    {
      stage: 'Conversation',
      count: reachedConversation,
      valueCash: deals
        .filter((d) => d.status !== 'Lost' && d.stage === 'Conversation')
        .reduce((s, d) => s + d.quotedAmount * (d.cashSharePct / 100), 0),
      conversionPct: Number(contactToConv.toFixed(1)),
      planConversionPct: 25,
      vsPlanRatio: Number((contactToConv / 25).toFixed(2)),
      rag: rateRag(contactToConv, 25),
      isBottleneck: worstRatio.name === 'Contact → Conversation',
    },
    {
      stage: 'Proposal',
      count: reachedProposal,
      valueCash: deals
        .filter((d) => d.status !== 'Lost' && d.stage === 'Proposal')
        .reduce((s, d) => s + d.quotedAmount * (d.cashSharePct / 100), 0),
      conversionPct: Number(convToProp.toFixed(1)),
      planConversionPct: 50,
      vsPlanRatio: Number((convToProp / 50).toFixed(2)),
      rag: rateRag(convToProp, 50),
      isBottleneck: worstRatio.name === 'Conversation → Proposal',
    },
    {
      stage: 'Signed',
      count: reachedSigned,
      valueCash: signedCashValue,
      conversionPct: Number(propToSigned.toFixed(1)),
      planConversionPct: 25,
      vsPlanRatio: Number((propToSigned / 25).toFixed(2)),
      rag: rateRag(propToSigned, 25),
      isBottleneck: worstRatio.name === 'Proposal → Signed',
    },
    {
      stage: 'Cash Collected',
      count: reachedPaid,
      valueCash: totalCashCollected,
      conversionPct: Number(signedToCash.toFixed(1)),
      planConversionPct: 90,
      vsPlanRatio: Number((signedToCash / 90).toFixed(2)),
      rag: rateRag(signedToCash, 90),
      isBottleneck: worstRatio.name === 'Signed → Cash',
    },
  ];

  // Campaign Analytics (SOP Section 8 & Appendix E)
  const campaignAnalytics: CampaignAnalytics[] = campaigns.map((camp) => {
    const cDeals = deals.filter((d) => d.campaignId === camp.id);
    const cSpend = spend
      .filter((s) => s.campaignId === camp.id)
      .reduce((sum, s) => sum + s.amount, 0);

    const convCount = Math.max(
      cDeals.filter((d) => d.conversationDate || DEAL_STAGES.indexOf(d.stage) >= 1).length,
      0
    );
    const propCount = cDeals.filter(
      (d) => d.proposalSentDate || DEAL_STAGES.indexOf(d.stage) >= 2
    ).length;
    const cSignedDeals = cDeals.filter(
      (d) => d.status !== 'Lost' && (d.stage === 'Signed' || d.stage === 'Paid')
    );
    const cPaidDeals = cDeals.filter((d) => d.status !== 'Lost' && d.stage === 'Paid');
    const cLostDeals = cDeals.filter((d) => d.status === 'Lost');

    const cSignedCash = cSignedDeals.reduce(
      (s, d) => s + d.committedAmount * (d.cashSharePct / 100),
      0
    );
    const cCashCollected = cDeals.reduce(
      (s, d) => s + (paidByDeal.get(d.id) ?? 0),
      0
    );

    const contactToConvPct =
      camp.prospectsContacted > 0
        ? (convCount / camp.prospectsContacted) * 100
        : 0;
    const convToPropPct = convCount > 0 ? (propCount / convCount) * 100 : 0;
    const propToSignedPct =
      propCount > 0 ? (cSignedDeals.length / propCount) * 100 : 0;

    const cAvgDeal =
      cSignedDeals.length > 0 ? cSignedCash / cSignedDeals.length : 0;
    const cCycles = cSignedDeals
      .filter((d) => d.conversationDate && d.signedDate)
      .map((d) => Math.max(0, daysBetween(d.conversationDate!, d.signedDate!)));
    const avgDaysToClose =
      cCycles.length > 0
        ? cCycles.reduce((a, b) => a + b, 0) / cCycles.length
        : null;

    const avgCashSharePct =
      cDeals.length > 0
        ? cDeals.reduce((s, d) => s + d.cashSharePct, 0) / cDeals.length
        : 100;

    const costPerRupee = cCashCollected > 0 ? cSpend / cCashCollected : null;
    const retMultiple = cSpend > 0 ? cCashCollected / cSpend : null;

    const sampleReached = camp.prospectsContacted >= camp.minSample;

    // Evaluate against plan (SOP Section 8: >=120% Scale, 70-120% Change, <70% Stop, only after minSample)
    const convRatio =
      camp.planContactToConvPct > 0
        ? contactToConvPct / camp.planContactToConvPct
        : 1;
    const winRatio =
      camp.planPropToSignedPct > 0
        ? propToSignedPct / camp.planPropToSignedPct
        : 1;
    const compositeRatio = (convRatio + winRatio) / 2;

    let recommendedSignal: CampaignDecision = 'Pending';
    let signalReason = `Sample ${camp.prospectsContacted}/${camp.minSample} contacted — hold decision until min sample reached.`;
    let rag: RagStatus = 'amber';

    if (sampleReached) {
      if (camp.id === 'CAMP-4' && avgCashSharePct < 60) {
        recommendedSignal = 'Stop';
        signalReason = `Cash share ${avgCashSharePct.toFixed(0)}% (<60% threshold across sample) — diluting cash target.`;
        rag = 'red';
      } else if (compositeRatio >= 1.2) {
        recommendedSignal = 'Scale';
        signalReason = `Performance at ${(compositeRatio * 100).toFixed(0)}% of plan (≥120% threshold) across ${camp.prospectsContacted} contacts.`;
        rag = 'green';
      } else if (compositeRatio >= 0.7) {
        recommendedSignal = 'Change';
        signalReason = `Performance at ${(compositeRatio * 100).toFixed(0)}% of plan (70–120% band) — test 1 variable.`;
        rag = 'amber';
      } else {
        recommendedSignal = 'Stop';
        signalReason = `Performance at ${(compositeRatio * 100).toFixed(0)}% of plan (<70% threshold) — pause & reallocate.`;
        rag = 'red';
      }
    }

    return {
      campaign: camp,
      prospectsContacted: camp.prospectsContacted,
      conversations: convCount,
      proposals: propCount,
      signed: cSignedDeals.length,
      paid: cPaidDeals.length,
      lost: cLostDeals.length,
      contactToConvPct: Number(contactToConvPct.toFixed(1)),
      convToPropPct: Number(convToPropPct.toFixed(1)),
      propToSignedPct: Number(propToSignedPct.toFixed(1)),
      signedCashValue: cSignedCash,
      cashCollected: cCashCollected,
      avgDealSize: cAvgDeal,
      avgDaysToClose: avgDaysToClose !== null ? Number(avgDaysToClose.toFixed(1)) : null,
      spendToDate: cSpend,
      costPerRupeeCollected: costPerRupee !== null ? Number(costPerRupee.toFixed(3)) : null,
      returnMultiple: retMultiple !== null ? Number(retMultiple.toFixed(1)) : null,
      avgCashSharePct: Number(avgCashSharePct.toFixed(0)),
      sampleReached,
      recommendedSignal,
      signalReason,
      rag,
    };
  });

  // Data Quality & Execution Metrics (Appendix A.5 & Section 9)
  const openDeals = deals.filter(
    (d) => d.status === 'Open' && d.stage !== 'Paid'
  );
  const staleDeals = openDeals.filter(
    (d) => daysBetween(d.lastActivityDate, todayIso) > 10
  );
  const staleDealSharePct =
    openDeals.length > 0 ? (staleDeals.length / openDeals.length) * 100 : 0;

  let evidenceValidCount = 0;
  const issues: DataQualityIssue[] = [];

  for (const d of deals) {
    const ev = checkDealEvidence(d);
    if (ev.complete) {
      evidenceValidCount++;
    } else {
      issues.push({
        id: `dq-ev-${d.id}`,
        severity: d.stage === 'Signed' || d.stage === 'Proposal' ? 'red' : 'amber',
        category: 'missing_evidence',
        entityType: 'deal',
        entityId: d.id,
        title: `${d.sponsorName} missing stage evidence`,
        detail: `Stage ${d.stage}: missing ${ev.missing.join(', ')}`,
        owner: d.owner,
      });
    }

    if (d.status === 'Open' && daysBetween(d.lastActivityDate, todayIso) > 10) {
      const age = daysBetween(d.lastActivityDate, todayIso);
      issues.push({
        id: `dq-stale-${d.id}`,
        severity: age > 14 ? 'red' : 'amber',
        category: 'stale_deal',
        entityType: 'deal',
        entityId: d.id,
        title: `${d.sponsorName} untouched for ${age} days`,
        detail: `No logged activity since ${d.lastActivityDate} (${d.stage})`,
        owner: d.owner,
      });
    }

    if (d.overlapFlag) {
      issues.push({
        id: `dq-overlap-${d.id}`,
        severity: 'amber',
        category: 'overlap',
        entityType: 'deal',
        entityId: d.id,
        title: `Campaign overlap flagged: ${d.sponsorName}`,
        detail: `Credited to first-conversation campaign (${d.campaignId})`,
        owner: d.owner,
      });
    }
  }

  const evidenceCompletenessPct =
    deals.length > 0 ? (evidenceValidCount / deals.length) * 100 : 100;

  const openTasks = tasks.filter(
    (t) => t.status !== 'Done' && t.status !== 'Cancelled'
  );
  const overdueTasks = openTasks.filter((t) => t.deadline < todayIso);
  const overdueTaskSharePct =
    openTasks.length > 0 ? (overdueTasks.length / openTasks.length) * 100 : 0;

  for (const t of overdueTasks) {
    issues.push({
      id: `dq-task-${t.id}`,
      severity: t.priority === 'P1' ? 'red' : 'amber',
      category: 'overdue_task',
      entityType: 'task',
      entityId: t.id,
      title: `Overdue ${t.priority} task: ${t.title}`,
      detail: `Deadline was ${t.deadline} · Owner: ${t.owner}`,
      owner: t.owner,
    });
  }

  for (const t of openTasks.filter((x) => x.status === 'Blocked')) {
    issues.push({
      id: `dq-blocked-${t.id}`,
      severity: 'amber',
      category: 'blocked_task',
      entityType: 'task',
      entityId: t.id,
      title: `Blocked task: ${t.title}`,
      detail: `Unblocker: ${t.blockedBy || 'Unassigned'} — ${t.blockedReason || 'No reason logged'}`,
      owner: t.owner,
    });
  }

  const dueTasks = tasks.filter(
    (t) => t.status !== 'Cancelled' && t.deadline <= todayIso
  );
  const completedOnTime = dueTasks.filter(
    (t) => t.status === 'Done' && (t.completedAt || t.deadline) <= t.deadline
  );
  const taskCompletionRatePct =
    dueTasks.length > 0 ? (completedOnTime.length / dueTasks.length) * 100 : 100;

  // Follow-up SLA adherence
  const invoicedSignedDeals = signedDeals.filter((d) => d.invoiceSentDate);
  const slaEligible = invoicedSignedDeals.filter(
    (d) => daysBetween(d.invoiceSentDate!, todayIso) >= 7
  );
  const slaMet = slaEligible.filter((d) => {
    if (d.stage === 'Paid') return true;
    if (!d.lastFollowedUpDate) return false;
    return daysBetween(d.invoiceSentDate!, d.lastFollowedUpDate) <= 7;
  });
  const followUpSlaPct =
    slaEligible.length > 0 ? (slaMet.length / slaEligible.length) * 100 : 100;

  // Appendix D RAG Thresholds
  const ragFlags: DashboardAnalytics['ragFlags'] = {
    cumulativeCashVsPlan:
      cumulativeCashVsPlanPct >= 95
        ? 'green'
        : cumulativeCashVsPlanPct >= 80
        ? 'amber'
        : 'red',
    projectedVsTarget:
      projectedVsTargetPct >= 95
        ? 'green'
        : projectedVsTargetPct >= 85
        ? 'amber'
        : 'red',
    coverageRatio:
      coverageRatio >= 1.1 ? 'green' : coverageRatio >= 0.9 ? 'amber' : 'red',
    avgDaysToCollect:
      (avgDaysToCollect ?? 0) <= 14
        ? 'green'
        : (avgDaysToCollect ?? 0) <= 21
        ? 'amber'
        : 'red',
    staleDealShare:
      staleDealSharePct <= 10
        ? 'green'
        : staleDealSharePct <= 20
        ? 'amber'
        : 'red',
    overdueTaskShare:
      overdueTaskSharePct <= 10
        ? 'green'
        : overdueTaskSharePct <= 25
        ? 'amber'
        : 'red',
    evidenceCompleteness:
      evidenceCompletenessPct >= 95
        ? 'green'
        : evidenceCompletenessPct >= 85
        ? 'amber'
        : 'red',
    dealConcentration:
      dealConcentrationPct <= 30
        ? 'green'
        : dealConcentrationPct <= 40
        ? 'amber'
        : 'red',
    costPerRupee:
      (costPerRupeeCollected ?? 0) <= 0.075
        ? 'green'
        : (costPerRupeeCollected ?? 0) <= 0.098
        ? 'amber'
        : 'red',
  };

  const redFlagCount = Object.values(ragFlags).filter((v) => v === 'red').length;
  const recoveryPlanTriggered =
    target.consecutiveReviewsBelowBase >= 2 ||
    (projectedCashBase < baseTarget && redFlagCount >= 2);

  return {
    asOf: db.lastUpdatedAt,
    daysToFestival,
    activeTarget,
    baseTarget,
    stretchTarget,
    cashCollected: Math.round(totalCashCollected),
    signedCashValue: Math.round(signedCashValue),
    outstandingReceivables: Math.round(outstandingReceivables),
    pipelineCashValue: Math.round(pipelineCashValue),
    weightedPipelineCash: Math.round(weightedPipelineCash),
    projectedCashBase,
    projectedCashDownside,
    projectedCashUpside,
    gapToActiveTarget: Math.round(gapToActiveTarget),
    gapToBaseTarget: Math.round(gapToBaseTarget),
    gapToStretchTarget: Math.round(gapToStretchTarget),
    requiredWeeklyRunRate: Math.round(requiredWeeklyRunRate),
    coverageRatio: Number(coverageRatio.toFixed(2)),
    avgDealSize: Math.round(avgDealSize),
    medianDealSize: Math.round(medianDealSize),
    dealConcentrationPct: Number(dealConcentrationPct.toFixed(1)),
    largestSignedSponsor,
    totalSpend: Math.round(totalSpend),
    costPerRupeeCollected:
      costPerRupeeCollected !== null ? Number(costPerRupeeCollected.toFixed(3)) : null,
    returnMultiple: returnMultiple !== null ? Number(returnMultiple.toFixed(1)) : null,
    avgSalesCycleDays:
      avgSalesCycleDays !== null ? Number(avgSalesCycleDays.toFixed(1)) : null,
    avgDaysToCollect:
      avgDaysToCollect !== null ? Number(avgDaysToCollect.toFixed(1)) : null,
    weekPlanCash,
    cumulativeCashVsPlanPct: Number(cumulativeCashVsPlanPct.toFixed(1)),
    projectedVsTargetPct: Number(projectedVsTargetPct.toFixed(1)),
    recoveryPlanTriggered,
    redFlagCount,
    ragFlags,
    funnel,
    bottleneckStage: worstRatio.name,
    campaigns: campaignAnalytics,
    collections,
    dataQuality: {
      evidenceCompletenessPct: Number(evidenceCompletenessPct.toFixed(1)),
      staleDealSharePct: Number(staleDealSharePct.toFixed(1)),
      overdueTaskSharePct: Number(overdueTaskSharePct.toFixed(1)),
      taskCompletionRatePct: Number(taskCompletionRatePct.toFixed(1)),
      followUpSlaPct: Number(followUpSlaPct.toFixed(1)),
      issues,
    },
  };
}
