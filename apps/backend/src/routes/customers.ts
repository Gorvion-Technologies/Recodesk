import { Router, Request } from 'express';
import { Prisma, Product, Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import { summarize } from '../utils/pending';
import { ExportColumn, parseFormat, sendCsv, sendPdf } from '../utils/export';

export const customersRouter = Router();

// Shared filter builder for the customer list + export endpoints.
function buildCustomerWhere(req: Request): Prisma.CustomerWhereInput {
  const { userId, role } = req.user!;
  const where: Prisma.CustomerWhereInput = whereForVisibility(userId, role);

  const search = (req.query.search as string | undefined)?.trim();
  const productFilter = req.query.product as Product | undefined;
  const locationFilter = (req.query.location as string | undefined)?.trim();

  if (search) {
    where.OR = [
      { customerName: { contains: search, mode: 'insensitive' } },
      { loanAccountNumber: { contains: search, mode: 'insensitive' } },
      { mobileNumber: { contains: search } },
    ];
  }
  if (productFilter && Object.values(Product).includes(productFilter)) {
    where.product = productFilter;
  }
  if (locationFilter) {
    where.location = { contains: locationFilter, mode: 'insensitive' };
  }
  return where;
}

const createCustomerSchema = z.object({
  customerName: z.string().min(1, 'Customer name is required').max(100),
  mobileNumber: z
    .string()
    .min(7, 'Mobile must be at least 7 digits')
    .max(20)
    .regex(/^\+?[0-9 ()-]+$/, 'Mobile must contain only digits and +()-'),
  address: z.string().min(1, 'Address is required').max(255),
  loanAccountNumber: z.string().min(1, 'Loan account number is required').max(50),
  originalLoanAmount: z.coerce.number().positive('Loan amount must be greater than 0'),
  installmentAmount: z.coerce.number().nonnegative('Installment must be 0 or more').default(0),
  tenureMonths: z.coerce.number().int().positive('Tenure must be at least 1 month').max(600).optional(),
  product: z.enum([Product.HDFC, Product.HERO, Product.CWC, Product.OTHERS]).default(Product.OTHERS),
  location: z.string().max(100).optional(),
  remarks: z.string().max(500).optional(),
  collectorId: z.string().cuid('Invalid collector').optional(),
});

const assignSupervisorSchema = z.object({ supervisorId: z.string().cuid() });
const assignCollectorSchema = z.object({ collectorId: z.string().cuid() });

function whereForVisibility(userId: string, role: Role): Prisma.CustomerWhereInput {
  switch (role) {
    case Role.ADMIN:
      return {};
    case Role.SUPERVISOR:
      return { supervisorId: userId };
    case Role.COLLECTOR:
      return { collectorId: userId };
  }
}

// POST /api/customers  (Admin)
customersRouter.post('/', requireAuth, requireRole(Role.ADMIN), async (req, res) => {
  const body = createCustomerSchema.parse(req.body);

  const existing = await prisma.customer.findUnique({
    where: { loanAccountNumber: body.loanAccountNumber },
  });
  if (existing) throw new HttpError(409, 'A customer with this loan account number already exists');

  // Admin assigns the customer directly to a Collector; the owning Supervisor
  // is derived from that collector so the supervisor -> collector chain stays
  // consistent.
  let supervisorId: string | undefined;
  let collectorId: string | undefined;
  if (body.collectorId) {
    const collector = await prisma.user.findUnique({ where: { id: body.collectorId } });
    if (!collector || collector.role !== Role.COLLECTOR) {
      throw new HttpError(400, 'collectorId must reference a valid Collector');
    }
    collectorId = collector.id;
    supervisorId = collector.supervisorId ?? undefined;
  }

  const customer = await prisma.customer.create({
    data: {
      customerName: body.customerName,
      mobileNumber: body.mobileNumber,
      address: body.address,
      loanAccountNumber: body.loanAccountNumber,
      originalLoanAmount: new Prisma.Decimal(body.originalLoanAmount),
      installmentAmount: new Prisma.Decimal(body.installmentAmount),
      tenureMonths: body.tenureMonths,
      product: body.product,
      location: body.location,
      remarks: body.remarks,
      supervisorId,
      collectorId,
    },
  });

  res.status(201).json(customer);
});

// GET /api/customers  (role-scoped list with pending summary)
customersRouter.get('/', requireAuth, async (req, res) => {
  const where = buildCustomerWhere(req);

  const customers = await prisma.customer.findMany({
    where,
    include: {
      collections: { select: { amount: true, status: true } },
      supervisor: { select: { id: true, fullName: true } },
      collector: { select: { id: true, fullName: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.json(
    customers.map((c) => {
      const { collections, ...rest } = c;
      return { ...rest, ...summarize({ id: c.id, originalLoanAmount: c.originalLoanAmount, collections }) };
    })
  );
});

// GET /api/customers/export?format=csv|pdf  (same filters as the list)
// NOTE: must be declared before GET /:id so "export" isn't read as an id.
customersRouter.get('/export', requireAuth, async (req, res) => {
  const where = buildCustomerWhere(req);
  const customers = await prisma.customer.findMany({
    where,
    include: {
      collections: { select: { amount: true, status: true } },
      supervisor: { select: { id: true, fullName: true } },
      collector: { select: { id: true, fullName: true } },
    },
    orderBy: { customerName: 'asc' },
  });

  const rows = customers.map((c) => {
    const summary = summarize({ id: c.id, originalLoanAmount: c.originalLoanAmount, collections: c.collections });
    return {
      customerName: c.customerName,
      loanAccountNumber: c.loanAccountNumber,
      mobileNumber: c.mobileNumber,
      product: c.product,
      location: c.location,
      originalLoanAmount: summary.originalLoanAmount,
      installmentAmount: new Prisma.Decimal(c.installmentAmount).toFixed(2),
      totalCollected: summary.totalCollected,
      pendingAmount: summary.pendingAmount,
      supervisor: c.supervisor?.fullName ?? '-',
      collector: c.collector?.fullName ?? '-',
    };
  });
  type Row = (typeof rows)[number];

  const columns: ExportColumn<Row>[] = [
    { header: 'Customer', get: (r) => r.customerName, width: 1.5 },
    { header: 'Loan Acct', get: (r) => r.loanAccountNumber, width: 1.1 },
    { header: 'Mobile', get: (r) => r.mobileNumber, width: 1 },
    { header: 'Product', get: (r) => r.product, width: 0.7 },
    { header: 'Location', get: (r) => r.location ?? '-', width: 1 },
    { header: 'Loan Amount', get: (r) => r.originalLoanAmount, align: 'right' },
    { header: 'Monthly EMI', get: (r) => r.installmentAmount, align: 'right' },
    { header: 'Collected', get: (r) => r.totalCollected, align: 'right' },
    { header: 'Pending', get: (r) => r.pendingAmount, align: 'right' },
    { header: 'Supervisor', get: (r) => r.supervisor, width: 1.1 },
    { header: 'Collector', get: (r) => r.collector, width: 1.1 },
  ];

  const format = parseFormat(req.query.format);
  if (format === 'csv') return sendCsv(res, 'customers', columns, rows);

  const tOutstanding = rows.reduce((s, r) => s.plus(r.pendingAmount), new Prisma.Decimal(0));
  return sendPdf(res, {
    filename: 'customers',
    title: 'Customers',
    meta: [{ label: 'Total outstanding', value: tOutstanding.toFixed(2) }],
    columns,
    rows,
  });
});

// GET /api/customers/:id  (role-scoped detail + collection history + pending)
customersRouter.get('/:id', requireAuth, async (req, res) => {
  const { userId, role } = req.user!;

  const customer = await prisma.customer.findUnique({
    where: { id: req.params.id },
    include: {
      collections: {
        orderBy: { collectedAt: 'desc' },
        include: { collectedBy: { select: { id: true, fullName: true, role: true } } },
      },
      supervisor: { select: { id: true, fullName: true } },
      collector: { select: { id: true, fullName: true } },
    },
  });

  if (!customer) throw new HttpError(404, 'Customer not found');

  if (role === Role.SUPERVISOR && customer.supervisorId !== userId) {
    throw new HttpError(403, 'Forbidden: customer not assigned to you');
  }
  if (role === Role.COLLECTOR && customer.collectorId !== userId) {
    throw new HttpError(403, 'Forbidden: customer not assigned to you');
  }

  const summary = summarize({
    id: customer.id,
    originalLoanAmount: customer.originalLoanAmount,
    collections: customer.collections.map((c) => ({ amount: c.amount, status: c.status })),
  });

  res.json({ ...customer, ...summary });
});

// PATCH /api/customers/:id/assign-supervisor  (Admin)
customersRouter.patch(
  '/:id/assign-supervisor',
  requireAuth,
  requireRole(Role.ADMIN),
  async (req, res) => {
    const { supervisorId } = assignSupervisorSchema.parse(req.body);

    const supervisor = await prisma.user.findUnique({ where: { id: supervisorId } });
    if (!supervisor || supervisor.role !== Role.SUPERVISOR) {
      throw new HttpError(400, 'supervisorId must reference a valid Supervisor');
    }

    const customer = await prisma.customer.findUnique({ where: { id: req.params.id } });
    if (!customer) throw new HttpError(404, 'Customer not found');

    const updated = await prisma.customer.update({
      where: { id: req.params.id },
      // Reassigning supervisor clears the collector to avoid mismatched chain
      data: { supervisorId, collectorId: null },
    });

    res.json(updated);
  }
);

// PATCH /api/customers/:id/assign-collector  (Admin, Supervisor)
// Assigning a collector also moves the customer to that collector's supervisor
// so the supervisor -> collector -> customer chain stays consistent. A
// Supervisor may only assign collectors on their own team; an Admin may assign
// any collector.
customersRouter.patch(
  '/:id/assign-collector',
  requireAuth,
  requireRole(Role.ADMIN, Role.SUPERVISOR),
  async (req, res) => {
    const { collectorId } = assignCollectorSchema.parse(req.body);
    const { userId, role } = req.user!;

    const customer = await prisma.customer.findUnique({ where: { id: req.params.id } });
    if (!customer) throw new HttpError(404, 'Customer not found');
    if (role === Role.SUPERVISOR && customer.supervisorId !== userId) {
      throw new HttpError(403, 'Forbidden: customer not assigned to you');
    }

    const collector = await prisma.user.findUnique({ where: { id: collectorId } });
    if (!collector || collector.role !== Role.COLLECTOR) {
      throw new HttpError(400, 'collectorId must reference a valid Collector');
    }
    if (role === Role.SUPERVISOR && collector.supervisorId !== userId) {
      throw new HttpError(403, 'Forbidden: collector is not under your team');
    }

    const updated = await prisma.customer.update({
      where: { id: req.params.id },
      // Keep the chain consistent: the customer's supervisor follows the collector.
      data: { collectorId, supervisorId: collector.supervisorId },
    });

    res.json(updated);
  }
);
