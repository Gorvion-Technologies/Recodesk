import { Router } from 'express';
import { NonPaymentReason, Prisma, Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db/prisma';
import { requireAuth } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';

export const nonPaymentsRouter = Router();

const upsertSchema = z.object({
  customerId: z.string().cuid('Invalid customer'),
  year: z.coerce.number().int().min(2000).max(2100),
  month: z.coerce.number().int().min(1).max(12),
  reason: z.nativeEnum(NonPaymentReason),
  note: z.string().max(500).optional(),
  // Accept 'YYYY-MM-DD' or ISO; omitted/empty -> no promise date.
  promisedToPayAt: z.coerce.date().optional(),
});

// Ensure the requester may act on this customer; returns the assigned collectorId.
async function assertCustomerAccess(
  customerId: string,
  userId: string,
  role: Role
): Promise<string> {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: { id: true, supervisorId: true, collectorId: true },
  });
  if (!customer) throw new HttpError(404, 'Customer not found');

  if (role === Role.COLLECTOR && customer.collectorId !== userId) {
    throw new HttpError(403, 'Forbidden: customer not assigned to you');
  }
  if (role === Role.SUPERVISOR && customer.supervisorId !== userId) {
    throw new HttpError(403, 'Forbidden: customer not assigned to your team');
  }
  if (!customer.collectorId) {
    throw new HttpError(400, 'Customer has no collector assigned yet');
  }
  return customer.collectorId;
}

// POST /api/non-payments — log/update why a customer didn't pay this month.
nonPaymentsRouter.post('/', requireAuth, async (req, res) => {
  const body = upsertSchema.parse(req.body);
  const { userId, role } = req.user!;

  const collectorId = await assertCustomerAccess(body.customerId, userId, role);

  const report = await prisma.nonPaymentReport.upsert({
    where: {
      customerId_year_month: { customerId: body.customerId, year: body.year, month: body.month },
    },
    update: {
      reason: body.reason,
      note: body.note,
      promisedToPayAt: body.promisedToPayAt ?? null,
    },
    create: {
      customerId: body.customerId,
      collectorId,
      year: body.year,
      month: body.month,
      reason: body.reason,
      note: body.note,
      promisedToPayAt: body.promisedToPayAt ?? null,
      createdById: userId,
    },
    include: {
      customer: { select: { id: true, customerName: true, loanAccountNumber: true } },
    },
  });

  res.status(201).json(report);
});

// GET /api/non-payments?year&month&collectorId?&customerId?  (role-scoped)
nonPaymentsRouter.get('/', requireAuth, async (req, res) => {
  const { userId, role } = req.user!;
  const where: Prisma.NonPaymentReportWhereInput = {};

  if (role === Role.COLLECTOR) {
    where.collectorId = userId;
  } else if (role === Role.SUPERVISOR) {
    where.customer = { supervisorId: userId };
  }

  if (req.query.year !== undefined) where.year = Number(req.query.year);
  if (req.query.month !== undefined) where.month = Number(req.query.month);
  if (req.query.customerId) where.customerId = req.query.customerId as string;
  if (req.query.collectorId && role !== Role.COLLECTOR) {
    where.collectorId = req.query.collectorId as string;
  }

  const reports = await prisma.nonPaymentReport.findMany({
    where,
    include: {
      customer: { select: { id: true, customerName: true, loanAccountNumber: true } },
      collector: { select: { id: true, fullName: true } },
    },
    orderBy: [{ year: 'desc' }, { month: 'desc' }],
    take: 500,
  });
  res.json(reports);
});

// DELETE /api/non-payments/:id  (e.g. logged in error, or the customer paid)
nonPaymentsRouter.delete('/:id', requireAuth, async (req, res) => {
  const { userId, role } = req.user!;
  const report = await prisma.nonPaymentReport.findUnique({
    where: { id: req.params.id },
    include: { customer: { select: { supervisorId: true, collectorId: true } } },
  });
  if (!report) throw new HttpError(404, 'Report not found');

  if (role === Role.COLLECTOR && report.customer.collectorId !== userId) {
    throw new HttpError(403, 'Forbidden');
  }
  if (role === Role.SUPERVISOR && report.customer.supervisorId !== userId) {
    throw new HttpError(403, 'Forbidden');
  }

  await prisma.nonPaymentReport.delete({ where: { id: report.id } });
  res.status(204).send();
});
