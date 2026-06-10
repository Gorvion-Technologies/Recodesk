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

// Aggregates count only APPROVED collections so PENDING UPI submissions
// don't inflate the numbers before Admin reviews them.
async function sumCollections(where: Prisma.CollectionWhereInput): Promise<string> {
  const result = await prisma.collection.aggregate({
    where: { ...where, status: CollectionStatus.APPROVED },
    _sum: { amount: true },
  });
  return (result._sum.amount ?? new Prisma.Decimal(0)).toFixed(2);
}

// GET /api/dashboard/admin
dashboardRouter.get('/admin', requireAuth, requireRole(Role.ADMIN), async (_req, res) => {
  const todayStart = startOfToday();

  const [totalCustomers, todaysCollection, totalOutstanding, pendingApprovalsCount, recent] =
    await Promise.all([
      prisma.customer.count(),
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
    totalCustomers,
    totalOutstanding,
    todaysCollection,
    pendingApprovalsCount,
    recentCollections: recent,
  });
});

// GET /api/dashboard/supervisor
dashboardRouter.get(
  '/supervisor',
  requireAuth,
  requireRole(Role.SUPERVISOR),
  async (req, res) => {
    const supervisorId = req.user!.userId;
    const todayStart = startOfToday();

    const customers = await prisma.customer.findMany({
      where: { supervisorId },
      select: { id: true },
    });
    const customerIds = customers.map((c) => c.id);

    const [assignedCustomers, todaysCollection, teamCollectionsTotal, pendingRecovery] =
      await Promise.all([
        Promise.resolve(customers.length),
        sumCollections({
          collectedAt: { gte: todayStart },
          customer: { supervisorId },
        }),
        sumCollections({ customer: { supervisorId } }),
        totalOutstandingAcrossCustomers(customerIds),
      ]);

    res.json({
      assignedCustomers,
      todaysCollection,
      teamCollectionsTotal,
      pendingRecovery,
    });
  }
);

// GET /api/dashboard/collector
dashboardRouter.get(
  '/collector',
  requireAuth,
  requireRole(Role.COLLECTOR),
  async (req, res) => {
    const collectorId = req.user!.userId;
    const todayStart = startOfToday();

    const customers = await prisma.customer.findMany({
      where: { collectorId },
      select: { id: true },
    });
    const customerIds = customers.map((c) => c.id);

    const [assignedCustomers, todaysCollection, totalRecovery, pendingRecovery] =
      await Promise.all([
        Promise.resolve(customers.length),
        sumCollections({ collectedAt: { gte: todayStart }, collectedById: collectorId }),
        sumCollections({ collectedById: collectorId }),
        totalOutstandingAcrossCustomers(customerIds),
      ]);

    res.json({
      assignedCustomers,
      todaysCollection,
      totalRecovery,
      pendingRecovery,
    });
  }
);
