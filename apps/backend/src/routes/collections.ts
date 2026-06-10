import { Router } from 'express';
import { CollectionStatus, Prisma, PaymentMode, Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import { publicUrlForUpload, screenshotUpload } from '../utils/upload';

export const collectionsRouter = Router();

const createCollectionSchema = z.object({
  customerId: z.string().cuid('Invalid customer'),
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  paymentMode: z.enum([PaymentMode.CASH, PaymentMode.UPI]),
  remarks: z.string().max(500).optional(),
});

const reviewSchema = z.object({
  note: z.string().max(500).optional(),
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
      include: { collections: { select: { amount: true, status: true } } },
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

    // Only APPROVED collections reduce the pending balance.
    // PENDING collections sit in a queue for Admin review.
    const approvedTotal = customer.collections
      .filter((c) => c.status === CollectionStatus.APPROVED)
      .reduce((s, c) => s.plus(c.amount), new Prisma.Decimal(0));
    const pending = new Prisma.Decimal(customer.originalLoanAmount).minus(approvedTotal);

    // UPI collections are PENDING until Admin approves; cap by remaining
    // balance only when this collection would auto-approve.
    const willAutoApprove = body.paymentMode === PaymentMode.CASH;
    if (willAutoApprove && new Prisma.Decimal(body.amount).gt(pending)) {
      throw new HttpError(
        400,
        `Amount exceeds pending balance. Pending = ${pending.toFixed(2)}`
      );
    }

    const status =
      body.paymentMode === PaymentMode.UPI ? CollectionStatus.PENDING : CollectionStatus.APPROVED;

    const collection = await prisma.collection.create({
      data: {
        customerId: body.customerId,
        collectedById: userId,
        amount: new Prisma.Decimal(body.amount),
        paymentMode: body.paymentMode,
        remarks: body.remarks,
        screenshotUrl: req.file ? publicUrlForUpload(req.file.filename) : null,
        status,
        reviewedAt: status === CollectionStatus.APPROVED ? new Date() : null,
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
// Query params:
//   ?customerId=...
//   ?status=PENDING|APPROVED|REJECTED
//   ?supervisorId=...     (filter by Supervisor whose team's customer this is)
//   ?collectorId=...      (filter by Collector who recorded it)
collectionsRouter.get('/', requireAuth, async (req, res) => {
  const { userId, role } = req.user!;
  const customerId = req.query.customerId as string | undefined;
  const statusFilter = req.query.status as CollectionStatus | undefined;
  const supervisorIdFilter = req.query.supervisorId as string | undefined;
  const collectorIdFilter = req.query.collectorId as string | undefined;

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
  if (statusFilter && Object.values(CollectionStatus).includes(statusFilter)) {
    where.status = statusFilter;
  }
  if (collectorIdFilter) where.collectedById = collectorIdFilter;
  if (supervisorIdFilter) {
    where.customer = { ...(where.customer as object), supervisorId: supervisorIdFilter };
  }

  const collections = await prisma.collection.findMany({
    where,
    include: {
      collectedBy: { select: { id: true, fullName: true, role: true } },
      customer: {
        select: {
          id: true, customerName: true, loanAccountNumber: true,
          product: true, location: true,
          supervisor: { select: { id: true, fullName: true } },
        },
      },
    },
    orderBy: { collectedAt: 'desc' },
    take: 200,
  });

  res.json(collections);
});

// PATCH /api/collections/:id/approve  (Admin only)
collectionsRouter.patch(
  '/:id/approve',
  requireAuth,
  requireRole(Role.ADMIN),
  async (req, res) => {
    const { note } = reviewSchema.parse(req.body ?? {});
    const collection = await prisma.collection.findUnique({
      where: { id: req.params.id },
      include: {
        customer: {
          include: { collections: { select: { amount: true, status: true } } },
        },
      },
    });
    if (!collection) throw new HttpError(404, 'Collection not found');
    if (collection.status !== CollectionStatus.PENDING) {
      throw new HttpError(409, `Collection is already ${collection.status.toLowerCase()}`);
    }

    // Re-verify the amount fits within current pending (other approvals may
    // have happened since this collection was submitted).
    const approvedTotal = collection.customer.collections
      .filter((c) => c.status === CollectionStatus.APPROVED)
      .reduce((s, c) => s.plus(c.amount), new Prisma.Decimal(0));
    const pending = new Prisma.Decimal(collection.customer.originalLoanAmount).minus(approvedTotal);
    if (new Prisma.Decimal(collection.amount).gt(pending)) {
      throw new HttpError(
        400,
        `Cannot approve: amount ${collection.amount} exceeds current pending ${pending.toFixed(2)}. Reject instead.`
      );
    }

    const updated = await prisma.collection.update({
      where: { id: collection.id },
      data: {
        status: CollectionStatus.APPROVED,
        reviewedAt: new Date(),
        reviewerNote: note,
      },
      include: {
        collectedBy: { select: { id: true, fullName: true, role: true } },
        customer: { select: { id: true, customerName: true, loanAccountNumber: true } },
      },
    });
    res.json(updated);
  }
);

// PATCH /api/collections/:id/reject  (Admin only)
collectionsRouter.patch(
  '/:id/reject',
  requireAuth,
  requireRole(Role.ADMIN),
  async (req, res) => {
    const { note } = reviewSchema.parse(req.body ?? {});
    const collection = await prisma.collection.findUnique({ where: { id: req.params.id } });
    if (!collection) throw new HttpError(404, 'Collection not found');
    if (collection.status !== CollectionStatus.PENDING) {
      throw new HttpError(409, `Collection is already ${collection.status.toLowerCase()}`);
    }

    const updated = await prisma.collection.update({
      where: { id: collection.id },
      data: {
        status: CollectionStatus.REJECTED,
        reviewedAt: new Date(),
        reviewerNote: note,
      },
      include: {
        collectedBy: { select: { id: true, fullName: true, role: true } },
        customer: { select: { id: true, customerName: true, loanAccountNumber: true } },
      },
    });
    res.json(updated);
  }
);
