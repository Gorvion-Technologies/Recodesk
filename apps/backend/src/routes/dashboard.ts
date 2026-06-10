import { Router } from 'express';
import { CollectionStatus, Prisma, Role } from '@prisma/client';
import { prisma } from '../db/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { totalOutstandingAcrossCustomers } from '../utils/pending';

export const dashboardRouter = Router();

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

type Range = 'today' | 'week' | 'month' | 'all';

function resolveRange(range: string | undefined): { start: Date | null; label: Range } {
  const r = (range as Range) ?? 'today';
  const now = new Date();
  switch (r) {
    case 'week': {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      return { start, label: 'week' };
    }
    case 'month': {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      return { start, label: 'month' };
    }
    case 'all':
      return { start: null, label: 'all' };
    case 'today':
    default: {
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      return { start, label: 'today' };
    }
  }
}

// Aggregates count only APPROVED collections so PENDING UPI submissions
// don't inflate the numbers before Admin reviews them.
async function sumCollections(where: Prisma.CollectionWhereInput): Promise<string> {
  const result = await prisma.collection.aggregate({
    where: { ...where, status: CollectionStatus.APPROVED },
    _sum: { amount: true },
  });
  return (result._sum.amount ?? new Prisma.Decimal(0)).toFixed(2);
}

// GET /api/dashboard/admin?range=today|week|month|all
dashboardRouter.get('/admin', requireAuth, requireRole(Role.ADMIN), async (req, res) => {
  const { start, label } = resolveRange(req.query.range as string | undefined);
  const todayStart = startOfToday();

  const rangeWhere = start ? { collectedAt: { gte: start } } : {};

  const [
    totalCustomers,
    rangeCollection,
    todaysCollection,
    totalOutstanding,
    pendingApprovalsCount,
    recent,
  ] = await Promise.all([
    prisma.customer.count(),
    sumCollections(rangeWhere),
    sumCollections({ collectedAt: { gte: todayStart } }),
    totalOutstandingAcrossCustomers(),
    prisma.collection.count({ where: { status: CollectionStatus.PENDING } }),
    prisma.collection.findMany({
      orderBy: { collectedAt: 'desc' },
      take: 10,
      include: {
        collectedBy: { select: { id: true, fullName: true, role: true } },
        customer: { select: { id: true, customerName: true, loanAccountNumber: true } },
      },
    }),
  ]);

  res.json({
    range: label,
    totalCustomers,
    totalOutstanding,
    todaysCollection,
    rangeCollection,
    pendingApprovalsCount,
    recentCollections: recent,
  });
});

// GET /api/dashboard/admin/monthly?months=12
// Returns monthly approved-collection totals for the last N months (default 12).
// Used by the dashboard chart. Bucketing is done in JS so we don't depend on
// Postgres-specific date functions through Prisma.
dashboardRouter.get(
  '/admin/monthly',
  requireAuth,
  requireRole(Role.ADMIN),
  async (req, res) => {
    const monthsParam = Number(req.query.months ?? 12);
    const months = Math.min(Math.max(Number.isFinite(monthsParam) ? monthsParam : 12, 1), 24);
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);

    const collections = await prisma.collection.findMany({
      where: {
        status: CollectionStatus.APPROVED,
        collectedAt: { gte: start },
      },
      select: { amount: true, collectedAt: true },
    });

    // Build bucket map: 'YYYY-MM' -> Decimal sum
    const buckets = new Map<string, Prisma.Decimal>();
    for (let i = 0; i < months; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - (months - 1 - i), 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      buckets.set(key, new Prisma.Decimal(0));
    }

    for (const c of collections) {
      const d = c.collectedAt;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const current = buckets.get(key);
      if (current) buckets.set(key, current.plus(c.amount));
    }

    const series = Array.from(buckets.entries()).map(([month, amount]) => ({
      month,
      amount: amount.toFixed(2),
    }));

    res.json({ months, series });
  }
);

// GET /api/dashboard/supervisor?range=today|week|month|all
dashboardRouter.get(
  '/supervisor',
  requireAuth,
  requireRole(Role.SUPERVISOR),
  async (req, res) => {
    const supervisorId = req.user!.userId;
    const { start, label } = resolveRange(req.query.range as string | undefined);
    const todayStart = startOfToday();

    const customers = await prisma.customer.findMany({
      where: { supervisorId },
      select: { id: true },
    });
    const customerIds = customers.map((c) => c.id);

    const rangeWhere = start
      ? { collectedAt: { gte: start }, customer: { supervisorId } }
      : { customer: { supervisorId } };

    const [assignedCustomers, todaysCollection, rangeCollection, teamCollectionsTotal, pendingRecovery] =
      await Promise.all([
        Promise.resolve(customers.length),
        sumCollections({
          collectedAt: { gte: todayStart },
          customer: { supervisorId },
        }),
        sumCollections(rangeWhere),
        sumCollections({ customer: { supervisorId } }),
        totalOutstandingAcrossCustomers(customerIds),
      ]);

    res.json({
      range: label,
      assignedCustomers,
      todaysCollection,
      rangeCollection,
      teamCollectionsTotal,
      pendingRecovery,
    });
  }
);

// GET /api/dashboard/collector?range=today|week|month|all
dashboardRouter.get(
  '/collector',
  requireAuth,
  requireRole(Role.COLLECTOR),
  async (req, res) => {
    const collectorId = req.user!.userId;
    const { start, label } = resolveRange(req.query.range as string | undefined);
    const todayStart = startOfToday();

    const customers = await prisma.customer.findMany({
      where: { collectorId },
      select: { id: true },
    });
    const customerIds = customers.map((c) => c.id);

    const rangeWhere = start
      ? { collectedAt: { gte: start }, collectedById: collectorId }
      : { collectedById: collectorId };

    const [assignedCustomers, todaysCollection, rangeCollection, totalRecovery, pendingRecovery] =
      await Promise.all([
        Promise.resolve(customers.length),
        sumCollections({ collectedAt: { gte: todayStart }, collectedById: collectorId }),
        sumCollections(rangeWhere),
        sumCollections({ collectedById: collectorId }),
        totalOutstandingAcrossCustomers(customerIds),
      ]);

    res.json({
      range: label,
      assignedCustomers,
      todaysCollection,
      rangeCollection,
      totalRecovery,
      pendingRecovery,
    });
  }
);
