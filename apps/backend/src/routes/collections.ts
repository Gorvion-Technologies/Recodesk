import { Router, Request } from 'express';
import { CollectionStatus, Prisma, PaymentMode, Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import { publicUrlForUpload, screenshotUpload } from '../utils/upload';
import { parseDateRange } from '../utils/period';
import { ExportColumn, fmtAmount, parseFormat, sendCsv, sendPdf } from '../utils/export';

export const collectionsRouter = Router();

// Role-scoped where clause shared by the list and export endpoints.
// Supports ?customerId ?status ?supervisorId ?collectorId and the date
// filters ?from/?to or ?year/?month (applied to collectedAt).
function buildCollectionWhere(req: Request): Prisma.CollectionWhereInput {
  const { userId, role } = req.user!;
  const where: Prisma.CollectionWhereInput = {};

  if (role === Role.SUPERVISOR) {
    where.OR = [{ customer: { supervisorId: userId } }, { collectedById: userId }];
  } else if (role === Role.COLLECTOR) {
    where.collectedById = userId;
  }

  const customerId = req.query.customerId as string | undefined;
  const statusFilter = req.query.status as CollectionStatus | undefined;
  const supervisorIdFilter = req.query.supervisorId as string | undefined;
  const collectorIdFilter = req.query.collectorId as string | undefined;

  if (customerId) where.customerId = customerId;
  if (statusFilter && Object.values(CollectionStatus).includes(statusFilter)) {
    where.status = statusFilter;
  }
  if (collectorIdFilter) where.collectedById = collectorIdFilter;
  if (supervisorIdFilter) {
    where.customer = { ...(where.customer as object), supervisorId: supervisorIdFilter };
  }

  const { range } = parseDateRange(req.query as Record<string, unknown>);
  if (range) where.collectedAt = { gte: range.gte, lt: range.lt };

  return where;
}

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

const collectionListInclude = {
  collectedBy: { select: { id: true, fullName: true, role: true } },
  customer: {
    select: {
      id: true, customerName: true, loanAccountNumber: true,
      product: true, location: true,
      supervisor: { select: { id: true, fullName: true } },
    },
  },
} as const;

// GET /api/collections  (role-scoped list)
// Query params:
//   ?customerId=...
//   ?status=PENDING|APPROVED|REJECTED
//   ?supervisorId=...     (filter by Supervisor whose team's customer this is)
//   ?collectorId=...      (filter by Collector who recorded it)
//   ?from=YYYY-MM-DD&to=YYYY-MM-DD  or  ?year=YYYY&month=M  (collectedAt range)
collectionsRouter.get('/', requireAuth, async (req, res) => {
  const where = buildCollectionWhere(req);
  const collections = await prisma.collection.findMany({
    where,
    include: collectionListInclude,
    orderBy: { collectedAt: 'desc' },
    take: 200,
  });

  res.json(collections);
});

// GET /api/collections/export?format=csv|pdf  (same filters as the list)
collectionsRouter.get('/export', requireAuth, async (req, res) => {
  const where = buildCollectionWhere(req);
  const rows = await prisma.collection.findMany({
    where,
    include: collectionListInclude,
    orderBy: { collectedAt: 'desc' },
  });
  const format = parseFormat(req.query.format);
  const { label } = parseDateRange(req.query as Record<string, unknown>);

  type Row = (typeof rows)[number];
  const columns: ExportColumn<Row>[] = [
    { header: 'Date', get: (r) => r.collectedAt.toLocaleDateString('en-IN'), width: 0.9 },
    { header: 'Customer', get: (r) => r.customer.customerName, width: 1.4 },
    { header: 'Loan Acct', get: (r) => r.customer.loanAccountNumber, width: 1 },
    { header: 'Product', get: (r) => r.customer.product, width: 0.7 },
    { header: 'Location', get: (r) => r.customer.location ?? '-', width: 0.9 },
    { header: 'Collected By', get: (r) => r.collectedBy.fullName, width: 1.2 },
    { header: 'Mode', get: (r) => r.paymentMode, width: 0.6 },
    { header: 'Amount', get: (r) => fmtAmount(r.amount), align: 'right' },
    { header: 'Status', get: (r) => r.status, width: 0.8 },
    { header: 'Remarks', get: (r) => r.remarks ?? '', width: 1.3 },
  ];

  if (format === 'csv') return sendCsv(res, 'collections', columns, rows);

  const total = rows
    .filter((r) => r.status === CollectionStatus.APPROVED)
    .reduce((s, r) => s.plus(r.amount), new Prisma.Decimal(0));

  return sendPdf(res, {
    filename: 'collections',
    title: 'Collections',
    subtitle: label,
    meta: [{ label: 'Approved total', value: total.toFixed(2) }],
    columns,
    rows,
  });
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
