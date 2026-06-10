import { Router } from 'express';
import { Prisma, PaymentMode, Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import { publicUrlForUpload, screenshotUpload } from '../utils/upload';

export const collectionsRouter = Router();

const createCollectionSchema = z.object({
  customerId: z.string().cuid(),
  amount: z.coerce.number().positive(),
  paymentMode: z.enum([PaymentMode.CASH, PaymentMode.UPI]),
  remarks: z.string().max(500).optional(),
});

// POST /api/collections  (Collector or Supervisor)
// multipart/form-data: fields above + optional `screenshot` file (required if paymentMode=UPI)
collectionsRouter.post(
  '/',
  requireAuth,
  requireRole(Role.COLLECTOR, Role.SUPERVISOR),
  screenshotUpload.single('screenshot'),
  async (req, res) => {
    const body = createCollectionSchema.parse(req.body);
    const { userId, role } = req.user!;

    const customer = await prisma.customer.findUnique({
      where: { id: body.customerId },
      include: { collections: { select: { amount: true } } },
    });
    if (!customer) throw new HttpError(404, 'Customer not found');

    if (role === Role.COLLECTOR && customer.collectorId !== userId) {
      throw new HttpError(403, 'Forbidden: customer not assigned to you');
    }
    if (role === Role.SUPERVISOR && customer.supervisorId !== userId) {
      throw new HttpError(403, 'Forbidden: customer not assigned to you');
    }

    if (body.paymentMode === PaymentMode.UPI && !req.file) {
      throw new HttpError(400, 'UPI collections require a screenshot upload');
    }

    const totalCollected = customer.collections.reduce(
      (s, c) => s.plus(c.amount),
      new Prisma.Decimal(0)
    );
    const pending = new Prisma.Decimal(customer.originalLoanAmount).minus(totalCollected);
    if (new Prisma.Decimal(body.amount).gt(pending)) {
      throw new HttpError(
        400,
        `Amount exceeds pending balance. Pending = ${pending.toFixed(2)}`
      );
    }

    const collection = await prisma.collection.create({
      data: {
        customerId: body.customerId,
        collectedById: userId,
        amount: new Prisma.Decimal(body.amount),
        paymentMode: body.paymentMode,
        remarks: body.remarks,
        screenshotUrl: req.file ? publicUrlForUpload(req.file.filename) : null,
      },
      include: {
        collectedBy: { select: { id: true, fullName: true, role: true } },
        customer: { select: { id: true, customerName: true, loanAccountNumber: true } },
      },
    });

    res.status(201).json(collection);
  }
);

// GET /api/collections  (role-scoped list)
collectionsRouter.get('/', requireAuth, async (req, res) => {
  const { userId, role } = req.user!;
  const customerId = req.query.customerId as string | undefined;

  const where: Prisma.CollectionWhereInput = {};

  if (role === Role.ADMIN) {
    // no restriction
  } else if (role === Role.SUPERVISOR) {
    where.OR = [
      { customer: { supervisorId: userId } },
      { collectedById: userId },
    ];
  } else if (role === Role.COLLECTOR) {
    where.collectedById = userId;
  }

  if (customerId) where.customerId = customerId;

  const collections = await prisma.collection.findMany({
    where,
    include: {
      collectedBy: { select: { id: true, fullName: true, role: true } },
      customer: { select: { id: true, customerName: true, loanAccountNumber: true } },
    },
    orderBy: { collectedAt: 'desc' },
    take: 200,
  });

  res.json(collections);
});
