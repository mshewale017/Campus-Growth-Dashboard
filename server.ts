import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { z } from 'zod';
import {
  CampaignDecisionSchema,
  ChangeLogEntry,
  DatabaseState,
  Deal,
  DealFormSchema,
  DEAL_STAGES,
  Payment,
  PaymentFormSchema,
  SpendEntry,
  SpendFormSchema,
  TaskFormSchema,
  TaskItem,
  TaskPriority,
  TaskStatus,
  TASK_STATUSES,
  UserRole,
} from './src/shared/types.ts';
import { computeDashboardAnalytics, getTodayIso } from './src/shared/analytics.ts';
import { createBaselineDatabase } from './src/shared/baseline.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const LIVE_DB_PATH = path.resolve(DATA_DIR, 'live-db.json');
const BASELINE_DB_PATH = path.resolve(DATA_DIR, 'baseline-db.json');

const ALLOWED_ROLES: UserRole[] = [
  'Sponsorship Lead',
  'Finance Lead',
  'Outreach Member',
  'Data Owner',
];

function ensureDbFiles(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(BASELINE_DB_PATH)) {
    const baseline = createBaselineDatabase();
    fs.writeFileSync(BASELINE_DB_PATH, JSON.stringify(baseline, null, 2), 'utf-8');
  }
  if (!fs.existsSync(LIVE_DB_PATH)) {
    const baselineRaw = fs.readFileSync(BASELINE_DB_PATH, 'utf-8');
    fs.writeFileSync(LIVE_DB_PATH, baselineRaw, 'utf-8');
  }
}

function readDb(): DatabaseState {
  ensureDbFiles();
  const raw = fs.readFileSync(LIVE_DB_PATH, 'utf-8');
  return JSON.parse(raw) as DatabaseState;
}

function writeDb(db: DatabaseState): void {
  ensureDbFiles();
  db.lastUpdatedAt = new Date().toISOString();
  const tmpPath = `${LIVE_DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpPath, LIVE_DB_PATH);
}

function appendLog(
  db: DatabaseState,
  actor: { name: string; role: UserRole },
  entry: Omit<ChangeLogEntry, 'id' | 'timestamp' | 'actor' | 'actorRole'>
): void {
  db.changeLog.unshift({
    id: `LOG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString(),
    actor: actor.name,
    actorRole: actor.role,
    ...entry,
  });
  if (db.changeLog.length > 200) {
    db.changeLog = db.changeLog.slice(0, 200);
  }
}

function getActor(req: Request): { name: string; role: UserRole } {
  const rawRole = String(req.header('x-user-role') || 'Sponsorship Lead');
  const role = ALLOWED_ROLES.includes(rawRole as UserRole)
    ? (rawRole as UserRole)
    : 'Sponsorship Lead';
  const rawName = String(req.header('x-user-name') || role).trim().slice(0, 60);
  return { name: rawName || role, role };
}

function requireRole(roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const actor = getActor(req);
    if (!roles.includes(actor.role)) {
      return res.status(403).json({
        error: `Role "${actor.role}" is not authorized for this action. Required: ${roles.join(' or ')}.`,
      });
    }
    next();
  };
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  ensureDbFiles();

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // GET full dashboard state + computed analytics
  app.get('/api/dashboard', (_req: Request, res: Response) => {
    try {
      const db = readDb();
      const analytics = computeDashboardAnalytics(db);
      res.json({ state: db, analytics });
    } catch (err) {
      res.status(500).json({ error: 'Failed to load dashboard state.' });
    }
  });

  // CREATE deal
  app.post(
    '/api/deals',
    requireRole(['Sponsorship Lead', 'Outreach Member', 'Data Owner']),
    (req: Request, res: Response) => {
      const parsed = DealFormSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid deal payload',
          issues: parsed.error.issues,
        });
      }

      const data = parsed.data;
      if (data.stage === 'Paid') {
        return res.status(400).json({
          error:
            'A deal cannot be created directly as Paid. Create as Signed and log a verified payment (SOP F.2).',
        });
      }

      const db = readDb();
      const actor = getActor(req);
      const today = getTodayIso();

      const newSponsorId = `SP-${Date.now().toString().slice(-4)}`;
      const newDealId = `DEAL-${Date.now().toString().slice(-5)}`;

      const deal: Deal = {
        id: newDealId,
        sponsorId: newSponsorId,
        sponsorName: data.sponsorName.trim(),
        category: data.category.trim(),
        contactName: data.contactName.trim(),
        campaignId: data.campaignId,
        owner: data.owner.trim(),
        stage: data.stage,
        status: data.status,
        quotedAmount: Number(data.quotedAmount),
        committedAmount: Number(data.committedAmount),
        packageTier: data.packageTier,
        cashSharePct: Number(data.cashSharePct),
        inKindSharePct: Number(data.inKindSharePct),
        expectedPaymentDate: data.expectedPaymentDate,
        firstContactDate: data.firstContactDate,
        conversationDate: data.conversationDate || undefined,
        conversationSummary: data.conversationSummary || undefined,
        proposalSentDate: data.proposalSentDate || undefined,
        signedDate: data.signedDate || undefined,
        documentRef: data.documentRef || undefined,
        invoiceSentDate: data.invoiceSentDate || undefined,
        lostReason: data.lostReason ? data.lostReason : undefined,
        nextAction: data.nextAction?.trim() || 'Review next step',
        nextActionOwner: data.nextActionOwner?.trim() || data.owner.trim(),
        nextActionDeadline: data.nextActionDeadline || today,
        lastActivityDate: today,
        notes: data.notes?.trim() || undefined,
        updatedAt: today,
      };

      db.sponsors.unshift({
        id: newSponsorId,
        name: deal.sponsorName,
        category: deal.category,
        city: 'Bengaluru',
        sizeBand: 'Mid-Market',
        contactName: deal.contactName,
        sourceCampaignId: deal.campaignId,
        selectionScore: 80,
        status: deal.status === 'Lost' ? 'Lost' : 'Active',
      });

      db.deals.unshift(deal);
      appendLog(db, actor, {
        entityType: 'deal',
        entityId: deal.id,
        action: 'DEAL_CREATED',
        summary: `Created ${deal.sponsorName} at ${deal.stage} (${deal.packageTier}, ${deal.cashSharePct}% cash)`,
      });

      writeDb(db);
      const analytics = computeDashboardAnalytics(db);
      res.status(201).json({ deal, state: db, analytics });
    }
  );

  // UPDATE deal
  app.patch(
    '/api/deals/:id',
    requireRole(['Sponsorship Lead', 'Outreach Member', 'Data Owner', 'Finance Lead']),
    (req: Request, res: Response) => {
      const db = readDb();
      const idx = db.deals.findIndex((d) => d.id === req.params.id);
      if (idx === -1) {
        return res.status(404).json({ error: 'Deal not found.' });
      }

      const existing = db.deals[idx];
      const merged = { ...existing, ...req.body };

      const parsed = DealFormSchema.safeParse(merged);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Validation failed',
          issues: parsed.error.issues,
        });
      }

      const data = parsed.data;
      const totalPaid = db.payments
        .filter((p) => p.dealId === existing.id)
        .reduce((s, p) => s + p.amount, 0);
      const requiredCash = Number(data.committedAmount) * (Number(data.cashSharePct) / 100);

      if (data.stage === 'Paid' && totalPaid < requiredCash) {
        return res.status(400).json({
          error: `Cannot move to Paid: verified payments (₹${totalPaid.toLocaleString('en-IN')}) are less than committed cash (₹${requiredCash.toLocaleString('en-IN')}). Log a verified payment first (SOP F.2).`,
        });
      }

      const actor = getActor(req);
      const today = getTodayIso();

      const updated: Deal = {
        ...existing,
        sponsorName: data.sponsorName.trim(),
        category: data.category.trim(),
        contactName: data.contactName.trim(),
        campaignId: data.campaignId,
        owner: data.owner.trim(),
        stage: data.stage,
        status: data.status,
        quotedAmount: Number(data.quotedAmount),
        committedAmount: Number(data.committedAmount),
        packageTier: data.packageTier,
        cashSharePct: Number(data.cashSharePct),
        inKindSharePct: Number(data.inKindSharePct),
        expectedPaymentDate: data.expectedPaymentDate,
        firstContactDate: data.firstContactDate,
        conversationDate: data.conversationDate || undefined,
        conversationSummary: data.conversationSummary || undefined,
        proposalSentDate: data.proposalSentDate || undefined,
        signedDate: data.signedDate || undefined,
        documentRef: data.documentRef || undefined,
        invoiceSentDate: data.invoiceSentDate || undefined,
        lostReason: data.status === 'Lost' && data.lostReason ? data.lostReason : undefined,
        nextAction: data.nextAction?.trim() || existing.nextAction,
        nextActionOwner: data.nextActionOwner?.trim() || existing.nextActionOwner,
        nextActionDeadline: data.nextActionDeadline || existing.nextActionDeadline,
        lastActivityDate: today,
        notes: data.notes?.trim() || undefined,
        updatedAt: today,
      };

      db.deals[idx] = updated;
      appendLog(db, actor, {
        entityType: 'deal',
        entityId: updated.id,
        action:
          existing.stage !== updated.stage || existing.status !== updated.status
            ? 'DEAL_STAGE_OR_STATUS_CHANGED'
            : 'DEAL_UPDATED',
        summary: `Updated ${updated.sponsorName}: ${existing.stage}/${existing.status} → ${updated.stage}/${updated.status}`,
      });

      writeDb(db);
      const analytics = computeDashboardAnalytics(db);
      res.json({ deal: updated, state: db, analytics });
    }
  );

  // SOP F.2 explicitly forbids deleting deals
  app.delete('/api/deals/:id', (_req: Request, res: Response) => {
    res.status(405).json({
      error:
        'Deleting deals is prohibited by SOP Section 6 & Appendix F.2. Mark the deal as Lost with a reason code instead.',
    });
  });

  // BULK ACTIONS on deals (Reassign Owner, Mark Lost with Reason, Log Follow-up)
  const BulkDealSchema = z.object({
    dealIds: z.array(z.string()).min(1, 'Select at least one deal'),
    action: z.enum(['reassign_owner', 'mark_lost', 'log_followup']),
    owner: z.string().optional(),
    lostReason: z.enum(['budget', 'timing', 'no_response', 'competitor', 'brand_fit']).optional(),
  });

  app.post(
    '/api/deals/bulk',
    requireRole(['Sponsorship Lead', 'Outreach Member', 'Data Owner']),
    (req: Request, res: Response) => {
      const parsed = BulkDealSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid bulk request' });
      }
      const { dealIds, action, owner, lostReason } = parsed.data;
      if (action === 'reassign_owner' && !owner?.trim()) {
        return res.status(400).json({ error: 'Owner name is required for bulk reassignment.' });
      }
      if (action === 'mark_lost' && !lostReason) {
        return res.status(400).json({ error: 'Lost reason code is required by SOP F.2.' });
      }

      const db = readDb();
      const actor = getActor(req);
      const today = getTodayIso();
      let affected = 0;

      for (const deal of db.deals) {
        if (!dealIds.includes(deal.id)) continue;
        if (action === 'reassign_owner' && owner) {
          deal.owner = owner.trim();
          deal.nextActionOwner = owner.trim();
          deal.lastActivityDate = today;
          deal.updatedAt = today;
          affected++;
        } else if (action === 'mark_lost' && lostReason) {
          if (deal.stage === 'Paid') continue; // Do not mark paid deals lost in bulk
          deal.status = 'Lost';
          deal.lostReason = lostReason;
          deal.lastActivityDate = today;
          deal.updatedAt = today;
          affected++;
        } else if (action === 'log_followup') {
          deal.lastFollowedUpDate = today;
          deal.lastActivityDate = today;
          deal.updatedAt = today;
          affected++;
        }
      }

      appendLog(db, actor, {
        entityType: 'deal',
        entityId: dealIds.join(','),
        action: `BULK_${action.toUpperCase()}`,
        summary: `Bulk ${action.replace('_', ' ')} applied to ${affected} deal(s)`,
      });

      writeDb(db);
      const analytics = computeDashboardAnalytics(db);
      res.json({ affected, state: db, analytics });
    }
  );

  // LOG & VERIFY PAYMENT (Finance Lead or Sponsorship Lead)
  app.post(
    '/api/payments',
    requireRole(['Finance Lead', 'Sponsorship Lead']),
    (req: Request, res: Response) => {
      const parsed = PaymentFormSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid payment payload',
        });
      }

      const data = parsed.data;
      const db = readDb();
      const deal = db.deals.find((d) => d.id === data.dealId);
      if (!deal) {
        return res.status(404).json({ error: 'Deal not found.' });
      }
      if (deal.status === 'Lost') {
        return res.status(400).json({ error: 'Cannot log payment on a Lost deal.' });
      }
      if (DEAL_STAGES.indexOf(deal.stage) < 3) {
        return res.status(400).json({
          error: 'Deal must be in Signed stage before payments can be verified (SOP F.2).',
        });
      }
      if (deal.signedDate && data.dateReceived < deal.signedDate) {
        return res.status(400).json({
          error: `Payment date (${data.dateReceived}) cannot precede signed date (${deal.signedDate}).`,
        });
      }

      const payment: Payment = {
        id: `PAY-${Date.now().toString().slice(-5)}`,
        dealId: deal.id,
        amount: Number(data.amount),
        dateReceived: data.dateReceived,
        reference: data.reference.trim(),
        verifiedBy: data.verifiedBy.trim(),
      };

      db.payments.unshift(payment);

      const totalPaid = db.payments
        .filter((p) => p.dealId === deal.id)
        .reduce((s, p) => s + p.amount, 0);
      const requiredCash = deal.committedAmount * (deal.cashSharePct / 100);

      if (totalPaid >= requiredCash && requiredCash > 0) {
        deal.stage = 'Paid';
        deal.status = 'Won';
      }
      deal.lastActivityDate = getTodayIso();
      deal.updatedAt = getTodayIso();

      const actor = getActor(req);
      appendLog(db, actor, {
        entityType: 'payment',
        entityId: payment.id,
        action: 'PAYMENT_VERIFIED',
        summary: `Verified ₹${payment.amount.toLocaleString('en-IN')} for ${deal.sponsorName} (${payment.reference})`,
      });

      writeDb(db);
      const analytics = computeDashboardAnalytics(db);
      res.status(201).json({ payment, state: db, analytics });
    }
  );

  // RECORD CAMPAIGN DECISION (Scale / Change / Stop) — Sponsorship Lead only
  app.patch(
    '/api/campaigns/:id/decision',
    requireRole(['Sponsorship Lead']),
    (req: Request, res: Response) => {
      const parsed = CampaignDecisionSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid decision' });
      }

      const db = readDb();
      const camp = db.campaigns.find((c) => c.id === req.params.id);
      if (!camp) {
        return res.status(404).json({ error: 'Campaign not found.' });
      }

      const { decision, decisionReason, status } = parsed.data;
      if ((decision === 'Scale' || decision === 'Stop') && camp.prospectsContacted < camp.minSample) {
        return res.status(400).json({
          error: `SOP Section 8 blocks "${decision}" before minimum sample (${camp.prospectsContacted}/${camp.minSample} contacted).`,
        });
      }

      const prev = camp.decision;
      camp.decision = decision;
      camp.decisionReason = decisionReason.trim();
      if (status) {
        camp.status = status;
      } else if (decision === 'Stop') {
        camp.status = 'Stopped';
      } else if (decision === 'Scale' || decision === 'Change') {
        camp.status = 'Active';
      }

      const actor = getActor(req);
      appendLog(db, actor, {
        entityType: 'campaign',
        entityId: camp.id,
        action: 'CAMPAIGN_DECISION_UPDATED',
        summary: `${camp.name}: ${prev} → ${decision}`,
        reason: decisionReason.trim(),
      });

      writeDb(db);
      const analytics = computeDashboardAnalytics(db);
      res.json({ campaign: camp, state: db, analytics });
    }
  );

  // LOG CAMPAIGN SPEND
  app.post(
    '/api/spend',
    requireRole(['Sponsorship Lead', 'Finance Lead', 'Data Owner']),
    (req: Request, res: Response) => {
      const parsed = SpendFormSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid spend payload' });
      }
      const db = readDb();
      const camp = db.campaigns.find((c) => c.id === parsed.data.campaignId);
      if (!camp) {
        return res.status(404).json({ error: 'Campaign not found.' });
      }
      const entry: SpendEntry = {
        id: `SPD-${Date.now().toString().slice(-5)}`,
        campaignId: parsed.data.campaignId,
        amount: Number(parsed.data.amount),
        date: parsed.data.date,
        category: parsed.data.category,
        note: parsed.data.note.trim(),
      };
      db.spend.unshift(entry);
      appendLog(db, getActor(req), {
        entityType: 'spend',
        entityId: entry.id,
        action: 'SPEND_LOGGED',
        summary: `Logged ₹${entry.amount.toLocaleString('en-IN')} spend on ${camp.name} (${entry.category})`,
      });
      writeDb(db);
      res.status(201).json({ spend: entry, state: db, analytics: computeDashboardAnalytics(db) });
    }
  );

  // CREATE TASK
  app.post(
    '/api/tasks',
    requireRole(['Sponsorship Lead', 'Outreach Member', 'Data Owner', 'Finance Lead']),
    (req: Request, res: Response) => {
      const parsed = TaskFormSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid task payload' });
      }

      const data = parsed.data;
      const db = readDb();
      const today = getTodayIso();

      const task: TaskItem = {
        id: `TASK-${Date.now().toString().slice(-5)}`,
        title: data.title.trim(),
        linkedType: data.linkedType,
        linkedId: data.linkedId,
        linkedLabel: data.linkedLabel || 'General',
        owner: data.owner.trim(),
        priority: data.priority,
        status: data.status,
        blockedBy: data.status === 'Blocked' ? data.blockedBy?.trim() : undefined,
        blockedReason: data.status === 'Blocked' ? data.blockedReason?.trim() : undefined,
        deadline: data.deadline,
        createdBy: data.createdBy,
        confirmedBy: data.confirmedBy,
        completedAt: data.status === 'Done' ? today : undefined,
        createdAt: today,
      };

      db.tasks.unshift(task);
      appendLog(db, getActor(req), {
        entityType: 'task',
        entityId: task.id,
        action: 'TASK_CREATED',
        summary: `Created ${task.priority} task "${task.title}" (${task.owner}, due ${task.deadline})`,
      });

      writeDb(db);
      res.status(201).json({ task, state: db, analytics: computeDashboardAnalytics(db) });
    }
  );

  // UPDATE TASK
  app.patch(
    '/api/tasks/:id',
    requireRole(['Sponsorship Lead', 'Outreach Member', 'Data Owner', 'Finance Lead']),
    (req: Request, res: Response) => {
      const db = readDb();
      const idx = db.tasks.findIndex((t) => t.id === req.params.id);
      if (idx === -1) {
        return res.status(404).json({ error: 'Task not found.' });
      }
      const existing = db.tasks[idx];
      const merged = { ...existing, ...req.body };

      const parsed = TaskFormSchema.safeParse(merged);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid task update' });
      }

      const data = parsed.data;
      const today = getTodayIso();

      const updated: TaskItem = {
        ...existing,
        title: data.title.trim(),
        owner: data.owner.trim(),
        priority: data.priority as TaskPriority,
        status: data.status as TaskStatus,
        blockedBy: data.status === 'Blocked' ? data.blockedBy?.trim() : undefined,
        blockedReason: data.status === 'Blocked' ? data.blockedReason?.trim() : undefined,
        deadline: data.deadline,
        completedAt:
          data.status === 'Done'
            ? existing.completedAt || today
            : undefined,
      };

      db.tasks[idx] = updated;
      appendLog(db, getActor(req), {
        entityType: 'task',
        entityId: updated.id,
        action: 'TASK_UPDATED',
        summary: `Updated task "${updated.title}" → ${updated.status}`,
      });

      writeDb(db);
      res.json({ task: updated, state: db, analytics: computeDashboardAnalytics(db) });
    }
  );

  // CONFIRM COPILOT PROPOSED TASKS (Sponsorship Lead only per SOP Section 3 & Appendix G.4)
  const ConfirmCopilotTasksSchema = z.object({
    tasks: z.array(
      z.object({
        title: z.string().min(3),
        linkedType: z.enum(['deal', 'campaign', 'general']),
        linkedId: z.string().default(''),
        linkedLabel: z.string().default('General'),
        owner: z.string().min(1),
        priority: z.enum(['P1', 'P2', 'P3']),
        deadline: z.string().min(1),
      })
    ).min(1),
  });

  app.post(
    '/api/tasks/confirm-copilot',
    requireRole(['Sponsorship Lead']),
    (req: Request, res: Response) => {
      const parsed = ConfirmCopilotTasksSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid task list' });
      }

      const db = readDb();
      const actor = getActor(req);
      const today = getTodayIso();
      const created: TaskItem[] = [];

      for (const item of parsed.data.tasks) {
        const task: TaskItem = {
          id: `TASK-${Date.now().toString().slice(-5)}-${Math.floor(Math.random() * 100)}`,
          title: item.title.trim(),
          linkedType: item.linkedType,
          linkedId: item.linkedId,
          linkedLabel: item.linkedLabel,
          owner: item.owner.trim(),
          priority: item.priority,
          status: 'Not started',
          deadline: item.deadline,
          createdBy: 'copilot',
          confirmedBy: actor.name,
          createdAt: today,
        };
        db.tasks.unshift(task);
        created.push(task);
      }

      appendLog(db, actor, {
        entityType: 'task',
        entityId: created.map((t) => t.id).join(','),
        action: 'COPILOT_TASKS_CONFIRMED',
        summary: `Approved ${created.length} AI Copilot task(s)`,
      });

      writeDb(db);
      res.status(201).json({ created, state: db, analytics: computeDashboardAnalytics(db) });
    }
  );

  // UPDATE TARGET MODE (Base vs Stretch) or Target Config — Sponsorship Lead only
  const TargetPatchSchema = z.object({
    activeTargetMode: z.enum(['base', 'stretch']).optional(),
    baseCashTarget: z.coerce.number().positive().optional(),
    stretchCashTarget: z.coerce.number().positive().optional(),
    reason: z.string().optional(),
  });

  app.patch(
    '/api/target',
    requireRole(['Sponsorship Lead']),
    (req: Request, res: Response) => {
      const parsed = TargetPatchSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid target update.' });
      }

      const db = readDb();
      const actor = getActor(req);
      const prevMode = db.target.activeTargetMode;

      if (parsed.data.activeTargetMode) {
        db.target.activeTargetMode = parsed.data.activeTargetMode;
      }
      if (parsed.data.baseCashTarget) {
        db.target.baseCashTarget = parsed.data.baseCashTarget;
      }
      if (parsed.data.stretchCashTarget) {
        db.target.stretchCashTarget = parsed.data.stretchCashTarget;
      }

      appendLog(db, actor, {
        entityType: 'target',
        entityId: 'TARGET-CONFIG',
        action: 'TARGET_UPDATED',
        summary: `Target mode: ${prevMode} → ${db.target.activeTargetMode} (Base ₹${db.target.baseCashTarget.toLocaleString('en-IN')}, Stretch ₹${db.target.stretchCashTarget.toLocaleString('en-IN')})`,
        reason: parsed.data.reason,
      });

      writeDb(db);
      res.json({ state: db, analytics: computeDashboardAnalytics(db) });
    }
  );

  // RESTORE READ-ONLY BASELINE (SOP Section 9 & Section 12 & Appendix I.1)
  app.post(
    '/api/baseline/restore',
    requireRole(['Sponsorship Lead', 'Data Owner']),
    (req: Request, res: Response) => {
      ensureDbFiles();
      const baselineRaw = fs.readFileSync(BASELINE_DB_PATH, 'utf-8');
      const baseline = JSON.parse(baselineRaw) as DatabaseState;
      const actor = getActor(req);

      appendLog(baseline, actor, {
        entityType: 'system',
        entityId: 'BASELINE',
        action: 'BASELINE_RESTORED',
        summary: 'Restored working database from read-only baseline snapshot',
      });

      writeDb(baseline);
      res.json({ state: baseline, analytics: computeDashboardAnalytics(baseline) });
    }
  );

  // AI COPILOT ENDPOINT (Reads LIVE database + computed analytics; proposes tasks without auto-creating)
  const CopilotChatSchema = z.object({
    question: z.string().min(2).max(1500),
    history: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant']),
          text: z.string(),
        })
      )
      .max(12)
      .optional(),
  });

  app.post('/api/copilot/chat', async (req: Request, res: Response) => {
    const parsed = CopilotChatSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please enter a specific question for the Copilot.' });
    }

    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error:
          'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to use the AI Copilot.',
      });
    }

    try {
      const db = readDb();
      const analytics = computeDashboardAnalytics(db);
      const today = getTodayIso();

      // Build sanitized live context (excludes any personal phone/email PII per SOP 10.5)
      const liveContext = {
        asOf: analytics.asOf,
        today,
        currentWeek: db.target.currentWeek,
        daysToFestival: analytics.daysToFestival,
        targets: {
          activeMode: db.target.activeTargetMode,
          baseCashTargetINR: analytics.baseTarget,
          stretchCashTargetINR: analytics.stretchTarget,
          weekPlanCashINR: analytics.weekPlanCash,
        },
        headlineMetrics: {
          cashCollectedINR: analytics.cashCollected,
          signedCashValueINR: analytics.signedCashValue,
          outstandingReceivablesINR: analytics.outstandingReceivables,
          pipelineCashValueINR: analytics.pipelineCashValue,
          weightedPipelineCashINR: analytics.weightedPipelineCash,
          projectedCashBaseINR: analytics.projectedCashBase,
          projectedCashDownsideINR: analytics.projectedCashDownside,
          projectedCashUpsideINR: analytics.projectedCashUpside,
          gapToBaseTargetINR: analytics.gapToBaseTarget,
          gapToStretchTargetINR: analytics.gapToStretchTarget,
          coverageRatio: analytics.coverageRatio,
          requiredWeeklyRunRateINR: analytics.requiredWeeklyRunRate,
          dealConcentrationPct: analytics.dealConcentrationPct,
          largestSignedSponsor: analytics.largestSignedSponsor,
          recoveryPlanTriggered: analytics.recoveryPlanTriggered,
          redFlagCount: analytics.redFlagCount,
          ragFlags: analytics.ragFlags,
        },
        funnel: analytics.funnel,
        bottleneckStage: analytics.bottleneckStage,
        campaigns: analytics.campaigns.map((c) => ({
          id: c.campaign.id,
          name: c.campaign.name,
          owner: c.campaign.owner,
          status: c.campaign.status,
          recordedDecision: c.campaign.decision,
          recommendedSignal: c.recommendedSignal,
          signalReason: c.signalReason,
          sampleReached: c.sampleReached,
          minSample: c.campaign.minSample,
          prospectsContacted: c.prospectsContacted,
          conversations: c.conversations,
          proposals: c.proposals,
          signed: c.signed,
          contactToConvPct: c.contactToConvPct,
          convToPropPct: c.convToPropPct,
          propToSignedPct: c.propToSignedPct,
          signedCashValueINR: c.signedCashValue,
          cashCollectedINR: c.cashCollected,
          spendToDateINR: c.spendToDate,
          costPerRupeeCollected: c.costPerRupeeCollected,
          returnMultiple: c.returnMultiple,
          avgCashSharePct: c.avgCashSharePct,
        })),
        deals: db.deals.map((d) => ({
          id: d.id,
          sponsorName: d.sponsorName,
          category: d.category,
          campaignId: d.campaignId,
          owner: d.owner,
          stage: d.stage,
          status: d.status,
          packageTier: d.packageTier,
          quotedAmountINR: d.quotedAmount,
          committedAmountINR: d.committedAmount,
          cashSharePct: d.cashSharePct,
          expectedPaymentDate: d.expectedPaymentDate,
          signedDate: d.signedDate || null,
          invoiceSentDate: d.invoiceSentDate || null,
          lostReason: d.lostReason || null,
          lastActivityDate: d.lastActivityDate,
          nextAction: d.nextAction,
          nextActionDeadline: d.nextActionDeadline,
        })),
        collections: analytics.collections,
        tasks: db.tasks,
        dataQuality: analytics.dataQuality,
        recentChangeLog: db.changeLog.slice(0, 10),
      };

      const conversationTurns = (parsed.data.history || [])
        .map((m) => `${m.role === 'user' ? 'Lead' : 'Copilot'}: ${m.text}`)
        .join('\n');

      const systemInstruction = `You are the RISA Sponsorship Growth Center AI Copilot (SOP Section 10 & Appendix I).
Rules:
1. Answer strictly from the provided LIVE_DATA JSON. Never invent numbers, phone numbers, emails, or external facts.
2. If the user asks for something missing from LIVE_DATA (e.g., sponsor phone numbers, emails, unlogged contract clauses), explicitly state that the field is not present in the dashboard database and treat it as a data gap.
3. Show your calculation working when computing conversions, gaps, what-if scenarios, or comparisons. Label any what-if recalculation clearly as a "Scenario Calculation".
4. Respect SOP Section 8 minimum sample rule: do not recommend Scale or Stop on a campaign with sampleReached=false (<25 contacts).
5. Format INR figures cleanly (e.g. ₹5,95,000 or ₹5.95L) and keep answers concise, structured, and actionable (under 220 words unless listing deals).
6. Only populate proposedTasks when the user asks for actions, recommendations, or task creation, OR when a clear Red bottleneck/overdue collection warrants concrete follow-up tasks. Tasks are proposals only—never state they have already been created.`;

      const prompt = `LIVE_DATA (as of ${analytics.asOf}):
${JSON.stringify(liveContext)}

${conversationTurns ? `CONVERSATION HISTORY:\n${conversationTurns}\n` : ''}
USER QUESTION: ${parsed.data.question}`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              answer: {
                type: Type.STRING,
                description: 'Concise, evidence-grounded answer citing exact live figures and formulas.',
              },
              citedMetrics: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Up to 4 short key metric citations used in the answer.',
              },
              dataGaps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Any missing data fields that prevent a complete answer, or empty array.',
              },
              proposedTasks: {
                type: Type.ARRAY,
                description: 'Optional concrete tasks proposed for Lead confirmation (never auto-created).',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    linkedType: { type: Type.STRING, description: 'deal | campaign | general' },
                    linkedId: { type: Type.STRING },
                    linkedLabel: { type: Type.STRING },
                    owner: { type: Type.STRING },
                    priority: { type: Type.STRING, description: 'P1 | P2 | P3' },
                    deadline: { type: Type.STRING, description: 'YYYY-MM-DD' },
                    rationale: { type: Type.STRING },
                  },
                  required: ['title', 'linkedType', 'linkedId', 'linkedLabel', 'owner', 'priority', 'deadline', 'rationale'],
                },
              },
            },
            required: ['answer', 'citedMetrics', 'dataGaps', 'proposedTasks'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsedReply = JSON.parse(rawText);
      res.json({
        asOf: analytics.asOf,
        ...parsedReply,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gemini Copilot request failed.';
      const status =
        message.includes('403') || message.includes('PERMISSION_DENIED')
          ? 403
          : message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
          ? 429
          : 502;
      res.status(status).json({ error: message });
    }
  });

  // Vite dev middleware or static prod serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RISA Sponsorship Growth Center listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
