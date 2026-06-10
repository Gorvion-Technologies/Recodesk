import { Router } from 'express';
import { Prisma, Product, Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import { summarize } from '../utils/pending';

export const customersRouter = Router();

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
  product: z.enum([Product.HDFC, Product.HERO, Product.CWC, Product.OTHERS]).default(Product.OTHERS),
  location: z.string().max(100).optional(),
  remarks: z.string().max(500).optional(),
  supervisorId: z.string().cuid('Invalid supervisor').optional(),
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

  if (body.supervisorId) {
    const supervisor = await prisma.user.findUnique({ where: { id: body.supervisorId } });
    if (!supervisor || supervisor.role !== Role.SUPERVISOR) {
      throw new HttpError(400, 'supervisorId must reference a valid Supervisor');
    }
  }

  const customer = await prisma.customer.create({
    data: {
      customerName: body.customerName,
      mobileNumber: body.mobileNumber,
      address: body.address,
      loanAccountNumber: body.loanAccountNumber,
      originalLoanAmount: new Prisma.Decimal(body.originalLoanAmount),
      product: body.product,
      location: body.location,
      remarks: body.remarks,
      supervisorId: body.supervisorId,
    },
  });

  res.status(201).json(customer);
});

// GET /api/customers  (role-scoped list with pending summary)
customersRouter.get('/', requireAuth, async (req, res) => {
  const { userId, role } = req.user!;
  const search = (req.query.search as string | undefined)?.trim();
  const productFilter = req.query.product as Product | undefined;
  const locationFilter = (req.query.location as string | undefined)?.trim();

  const where: Prisma.CustomerWhereInput = whereForVisibility(userId, role);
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

// PATCH /api/customers/:id/assign-collector  (Supervisor)
customersRouter.patch(
  '/:id/assign-collector',
  requireAuth,
  requireRole(Role.SUPERVISOR),
  async (req, res) => {
    const { collectorId } = assignCollectorSchema.parse(req.body);
    const { userId } = req.user!;

    const customer = await prisma.customer.findUnique({ where: { id: req.params.id } });
    if (!customer) throw new HttpError(404, 'Customer not found');
    if (customer.supervisorId !== userId) {
      throw new HttpError(403, 'Forbidden: customer not assigned to you');
    }

    const collector = await prisma.user.findUnique({ where: { id: collectorId } });
    if (!collector || collector.role !== Role.COLLECTOR) {
      throw new HttpError(400, 'collectorId must reference a valid Collector');
    }
    if (collector.supervisorId !== userId) {
      throw new HttpError(403, 'Forbidden: collector is not under your team');
    }

    const updated = await prisma.customer.update({
      where: { id: req.params.id },
      data: { collectorId },
    });

    res.json(updated);
  }
);
