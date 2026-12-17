import { Router, Request } from 'express';
import { CollectionStatus, Prisma, Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import { monthLabel, monthRange, resolveMonth } from '../utils/period';
import { ExportColumn, parseFormat, sendCsv, sendPdf } from '../utils/export';

export const targetsRouter = Router();

interface ScopedCollector {
  id: string;
  fullName: string;
  username: string;
  supervisor: { fullName: string } | null;
}

// Resolve the set of collectors the requester is allowed to see, honoring
// optional collectorId / supervisorId filters.
async function resolveScopedCollectors(
  req: Request,
  filters: { collectorId?: string; supervisorId?: string }
): Promise<ScopedCollector[]> {
  const { userId, role } = req.user!;
  const where: Prisma.UserWhereInput = { role: Role.COLLECTOR };

  if (role === Role.COLLECTOR) {
    where.id = userId;
  } else if (role === Role.SUPERVISOR) {
    where.supervisorId = userId;
    if (filters.collectorId) where.id = filters.collectorId;
  } else {
    if (filters.supervisorId) where.supervisorId = filters.supervisorId;
    if (filters.collectorId) where.id = filters.collectorId;
  }

  return prisma.user.findMany({
    where,
    select: {
      id: true,
      fullName: true,
      username: true,
      supervisor: { select: { fullName: true } },
    },
    orderBy: { fullName: 'asc' },
  });
}

export interface PerformanceRow {
  collectorId: string;
  collectorName: string;
  username: string;
  supervisorName: string | null;
  hasTarget: boolean; // true when the collector has any expected amount (customers with EMI)
  target: string; // sum of per-customer expected amounts this month
  collected: string;
  shortfall: string; // target - collected, clamped at 0
  surplus: string; // collected - target, clamped at 0
  achievementPct: number | null;
  assignedCustomers: number;
  paidCustomers: number;
  unpaidCustomers: number;
  nonPaymentLogged: number;
}

// Expected amount a customer should pay this month: the per-month override
// (CustomerMonthlyDue) if one exists, otherwise the customer's base installment.
function expectedAmount(
  installment: Prisma.Decimal | string | number,
  override?: { expectedAmount: Prisma.Decimal } | null
): Prisma.Decimal {
  return override ? new Prisma.Decimal(override.expectedAmount) : new Prisma.Decimal(installment);
}

// Compute per-collector performance for a month from the scoped collector set.
async function computePerformance(
  collectors: ScopedCollector[],
  year: number,
  month: number
): Promise<PerformanceRow[]> {
  const ids = collectors.map((c) => c.id);
  if (ids.length === 0) return [];

  const range = monthRange(year, month);

  const [collections, customers, reports] = await Promise.all([
    prisma.collection.findMany({
      where: {
        collectedById: { in: ids },
        status: CollectionStatus.APPROVED,
        collectedAt: { gte: range.gte, lt: range.lt },
      },
      select: { collectedById: true, customerId: true, amount: true },
    }),
    prisma.customer.findMany({
      where: { collectorId: { in: ids } },
      select: { id: true, collectorId: true, installmentAmount: true },
    }),
    prisma.nonPaymentReport.groupBy({
      by: ['collectorId'],
      where: { collectorId: { in: ids }, year, month },
      _count: { _all: true },
    }),
  ]);

  // Per-customer monthly overrides for this month.
  const customerIds = customers.map((c) => c.id);
  const dues = customerIds.length
    ? await prisma.customerMonthlyDue.findMany({
        where: { customerId: { in: customerIds }, year, month },
        select: { customerId: true, expectedAmount: true },
      })
    : [];
  const dueByCustomer = new Map(dues.map((d) => [d.customerId, d]));

  const reportCountByCollector = new Map(reports.map((r) => [r.collectorId, r._count._all]));

  // Expected target (sum of per-customer expected) + assigned counts per collector.
  const expectedByCollector = new Map<string, Prisma.Decimal>();
  const assignedByCollector = new Map<string, number>();
  for (const cust of customers) {
    if (!cust.collectorId) continue;
    const exp = expectedAmount(cust.installmentAmount, dueByCustomer.get(cust.id));
    expectedByCollector.set(
      cust.collectorId,
      (expectedByCollector.get(cust.collectorId) ?? new Prisma.Decimal(0)).plus(exp)
    );
    assignedByCollector.set(cust.collectorId, (assignedByCollector.get(cust.collectorId) ?? 0) + 1);
  }

  // collected sum + distinct paying customers per collector
  const collectedByCollector = new Map<string, Prisma.Decimal>();
  const payingCustomersByCollector = new Map<string, Set<string>>();
  for (const c of collections) {
    collectedByCollector.set(
      c.collectedById,
      (collectedByCollector.get(c.collectedById) ?? new Prisma.Decimal(0)).plus(c.amount)
    );
    if (!payingCustomersByCollector.has(c.collectedById)) {
      payingCustomersByCollector.set(c.collectedById, new Set());
    }
    payingCustomersByCollector.get(c.collectedById)!.add(c.customerId);
  }

  return collectors.map((col) => {
    const targetAmount = expectedByCollector.get(col.id) ?? new Prisma.Decimal(0);
    const collected = collectedByCollector.get(col.id) ?? new Prisma.Decimal(0);
    const assigned = assignedByCollector.get(col.id) ?? 0;
    const paid = payingCustomersByCollector.get(col.id)?.size ?? 0;

    const shortfall = Prisma.Decimal.max(targetAmount.minus(collected), 0);
    const surplus = Prisma.Decimal.max(collected.minus(targetAmount), 0);
    const achievementPct = targetAmount.gt(0)
      ? Math.round(collected.div(targetAmount).times(100).toNumber() * 10) / 10
      : null;

    return {
      collectorId: col.id,
      collectorName: col.fullName,
      username: col.username,
      supervisorName: col.supervisor?.fullName ?? null,
      hasTarget: targetAmount.gt(0),
      target: targetAmount.toFixed(2),
      collected: collected.toFixed(2),
      shortfall: shortfall.toFixed(2),
      surplus: surplus.toFixed(2),
      achievementPct,
      assignedCustomers: assigned,
      paidCustomers: paid,
      unpaidCustomers: Math.max(assigned - paid, 0),
      nonPaymentLogged: reportCountByCollector.get(col.id) ?? 0,
    };
  });
}

// GET /api/targets/performance?year&month&collectorId?&supervisorId?
// Core feature-1 summary: target (sum of installments) vs collected vs shortfall
// + paid/unpaid counts.
targetsRouter.get('/performance', requireAuth, async (req, res) => {
  const { year, month } = resolveMonth(req.query as Record<string, unknown>);
  const collectors = await resolveScopedCollectors(req, {
    collectorId: req.query.collectorId as string | undefined,
    supervisorId: req.query.supervisorId as string | undefined,
  });
  const rows = await computePerformance(collectors, year, month);

  const totals = rows.reduce(
    (acc, r) => ({
      target: acc.target.plus(r.target),
      collected: acc.collected.plus(r.collected),
      shortfall: acc.shortfall.plus(r.shortfall),
      assignedCustomers: acc.assignedCustomers + r.assignedCustomers,
      paidCustomers: acc.paidCustomers + r.paidCustomers,
      unpaidCustomers: acc.unpaidCustomers + r.unpaidCustomers,
    }),
    {
      target: new Prisma.Decimal(0),
      collected: new Prisma.Decimal(0),
      shortfall: new Prisma.Decimal(0),
      assignedCustomers: 0,
      paidCustomers: 0,
      unpaidCustomers: 0,
    }
  );

  res.json({
    year,
    month,
    label: monthLabel(year, month),
    rows,
    totals: {
      target: totals.target.toFixed(2),
      collected: totals.collected.toFixed(2),
      shortfall: totals.shortfall.toFixed(2),
      assignedCustomers: totals.assignedCustomers,
      paidCustomers: totals.paidCustomers,
      unpaidCustomers: totals.unpaidCustomers,
    },
  });
});

// GET /api/targets/performance/export?format=csv|pdf&year&month...
targetsRouter.get('/performance/export', requireAuth, async (req, res) => {
  const { year, month } = resolveMonth(req.query as Record<string, unknown>);
  const collectors = await resolveScopedCollectors(req, {
    collectorId: req.query.collectorId as string | undefined,
    supervisorId: req.query.supervisorId as string | undefined,
  });
  const rows = await computePerformance(collectors, year, month);
  const format = parseFormat(req.query.format);

  const columns: ExportColumn<PerformanceRow>[] = [
    { header: 'Collector', get: (r) => r.collectorName, width: 1.6 },
    { header: 'Supervisor', get: (r) => r.supervisorName ?? '-', width: 1.4 },
    { header: 'Target', get: (r) => r.target, align: 'right' },
    { header: 'Collected', get: (r) => r.collected, align: 'right' },
    { header: 'Shortfall', get: (r) => r.shortfall, align: 'right' },
    { header: 'Achieved %', get: (r) => (r.achievementPct === null ? '-' : String(r.achievementPct)), align: 'right' },
    { header: 'Customers', get: (r) => r.assignedCustomers, align: 'right', width: 0.7 },
    { header: 'Paid', get: (r) => r.paidCustomers, align: 'right', width: 0.6 },
    { header: 'Unpaid', get: (r) => r.unpaidCustomers, align: 'right', width: 0.6 },
  ];

  const filename = `performance_${year}-${String(month).padStart(2, '0')}`;
  if (format === 'csv') return sendCsv(res, filename, columns, rows);

  const tTarget = rows.reduce((s, r) => s.plus(r.target), new Prisma.Decimal(0));
  const tCollected = rows.reduce((s, r) => s.plus(r.collected), new Prisma.Decimal(0));
  const tShortfall = rows.reduce((s, r) => s.plus(r.shortfall), new Prisma.Decimal(0));

  return sendPdf(res, {
    filename,
    title: 'Collector Performance',
    subtitle: monthLabel(year, month),
    columns,
    rows,
    totals: ['Total', '', tTarget.toFixed(2), tCollected.toFixed(2), tShortfall.toFixed(2), '', '', '', ''],
  });
});

interface BreakdownCustomer {
  id: string;
  customerName: string;
  loanAccountNumber: string;
  product: string;
  location: string | null;
  mobileNumber: string;
  pendingAmount: string;
  installmentAmount: string; // base monthly EMI
  expectedAmount: string; // expected this month (override ?? installment)
  hasOverride: boolean; // true when a per-month override is set
  dueNote: string | null;
  paidThisMonth: boolean;
  amountPaidThisMonth: string;
  lastPaymentAt: string | null;
  reason: string | null;
  reasonNote: string | null;
  promisedToPayAt: string | null;
}

// Build the per-customer expected/paid breakdown for one collector + month.
async function buildBreakdown(collectorId: string, year: number, month: number) {
  const range = monthRange(year, month);

  const [collector, customers] = await Promise.all([
    prisma.user.findUnique({
      where: { id: collectorId },
      select: { id: true, fullName: true, username: true, supervisor: { select: { fullName: true } } },
    }),
    prisma.customer.findMany({
      where: { collectorId },
      orderBy: { customerName: 'asc' },
      include: {
        collections: {
          where: { status: CollectionStatus.APPROVED },
          select: { amount: true, collectedAt: true },
          orderBy: { collectedAt: 'desc' },
        },
        nonPaymentReports: {
          where: { year, month },
          select: { reason: true, note: true, promisedToPayAt: true },
        },
        monthlyDues: {
          where: { year, month },
          select: { expectedAmount: true, note: true },
        },
      },
    }),
  ]);

  const rows: BreakdownCustomer[] = customers.map((cust) => {
    const approvedTotal = cust.collections.reduce(
      (s, c) => s.plus(c.amount),
      new Prisma.Decimal(0)
    );
    const monthCollections = cust.collections.filter(
      (c) => c.collectedAt >= range.gte! && c.collectedAt < range.lt!
    );
    const monthTotal = monthCollections.reduce((s, c) => s.plus(c.amount), new Prisma.Decimal(0));
    const lastPayment = cust.collections[0]?.collectedAt ?? null; // collections ordered desc
    const report = cust.nonPaymentReports[0] ?? null;
    const due = cust.monthlyDues[0] ?? null;
    const expected = expectedAmount(cust.installmentAmount, due);

    return {
      id: cust.id,
      customerName: cust.customerName,
      loanAccountNumber: cust.loanAccountNumber,
      product: cust.product,
      location: cust.location,
      mobileNumber: cust.mobileNumber,
      pendingAmount: new Prisma.Decimal(cust.originalLoanAmount).minus(approvedTotal).toFixed(2),
      installmentAmount: new Prisma.Decimal(cust.installmentAmount).toFixed(2),
      expectedAmount: expected.toFixed(2),
      hasOverride: !!due,
      dueNote: due?.note ?? null,
      paidThisMonth: monthTotal.gt(0),
      amountPaidThisMonth: monthTotal.toFixed(2),
      lastPaymentAt: lastPayment ? lastPayment.toISOString() : null,
      reason: report?.reason ?? null,
      reasonNote: report?.note ?? null,
      promisedToPayAt: report?.promisedToPayAt ? report.promisedToPayAt.toISOString() : null,
    };
  });

  return { collector, rows };
}

// GET /api/targets/breakdown?collectorId&year&month
// Feature-1 drill-down: each assigned customer's expected vs paid this month,
// with the logged reason for non-payment. Also powers the "plan / assign
// collection" editor (supervisor adjusts the expected amounts).
targetsRouter.get('/breakdown', requireAuth, async (req, res) => {
  const collectorId = req.query.collectorId as string | undefined;
  if (!collectorId) throw new HttpError(400, 'collectorId is required');

  const allowed = await resolveScopedCollectors(req, { collectorId });
  if (!allowed.some((c) => c.id === collectorId)) {
    throw new HttpError(403, 'Forbidden: collector not in your scope');
  }

  const { year, month } = resolveMonth(req.query as Record<string, unknown>);
  const { collector, rows } = await buildBreakdown(collectorId, year, month);
  if (!collector) throw new HttpError(404, 'Collector not found');

  const collected = rows.reduce((s, r) => s.plus(r.amountPaidThisMonth), new Prisma.Decimal(0));
  const totalExpected = rows.reduce((s, r) => s.plus(r.expectedAmount), new Prisma.Decimal(0));
  const paidCustomers = rows.filter((r) => r.paidThisMonth).length;

  res.json({
    year,
    month,
    label: monthLabel(year, month),
    collector,
    target: totalExpected.toFixed(2),
    totalExpected: totalExpected.toFixed(2),
    collected: collected.toFixed(2),
    assignedCustomers: rows.length,
    paidCustomers,
    unpaidCustomers: rows.length - paidCustomers,
    customers: rows,
  });
});

// GET /api/targets/breakdown/export?format=csv|pdf&collectorId&year&month
targetsRouter.get('/breakdown/export', requireAuth, async (req, res) => {
  const collectorId = req.query.collectorId as string | undefined;
  if (!collectorId) throw new HttpError(400, 'collectorId is required');

  const allowed = await resolveScopedCollectors(req, { collectorId });
  const match = allowed.find((c) => c.id === collectorId);
  if (!match) throw new HttpError(403, 'Forbidden: collector not in your scope');

  const { year, month } = resolveMonth(req.query as Record<string, unknown>);
  const { rows } = await buildBreakdown(collectorId, year, month);
  const format = parseFormat(req.query.format);

  const columns: ExportColumn<BreakdownCustomer>[] = [
    { header: 'Customer', get: (r) => r.customerName, width: 1.5 },
    { header: 'Loan Acct', get: (r) => r.loanAccountNumber, width: 1.1 },
    { header: 'Product', get: (r) => r.product, width: 0.7 },
    { header: 'Expected', get: (r) => r.expectedAmount, align: 'right' },
    { header: 'Paid This Month', get: (r) => (r.paidThisMonth ? 'Yes' : 'No'), width: 0.8 },
    { header: 'Amount Paid', get: (r) => r.amountPaidThisMonth, align: 'right' },
    { header: 'Reason (if unpaid)', get: (r) => r.reason ?? '', width: 1.4 },
    { header: 'Note', get: (r) => r.reasonNote ?? '', width: 1.4 },
  ];

  const filename = `breakdown_${match.username}_${year}-${String(month).padStart(2, '0')}`;
  if (format === 'csv') return sendCsv(res, filename, columns, rows);

  const tExpected = rows.reduce((s, r) => s.plus(r.expectedAmount), new Prisma.Decimal(0));
  const tPaid = rows.reduce((s, r) => s.plus(r.amountPaidThisMonth), new Prisma.Decimal(0));

  return sendPdf(res, {
    filename,
    title: `Customer Breakdown — ${match.fullName}`,
    subtitle: monthLabel(year, month),
    columns,
    rows,
    totals: ['Total', '', '', tExpected.toFixed(2), '', tPaid.toFixed(2), '', ''],
  });
});

const planSchema = z.object({
  collectorId: z.string().cuid('Invalid collector'),
  year: z.coerce.number().int().min(2000).max(2100),
  month: z.coerce.number().int().min(1).max(12),
  dues: z
    .array(
      z.object({
        customerId: z.string().cuid(),
        expectedAmount: z.coerce.number().nonnegative('Expected amount must be 0 or more'),
        note: z.string().max(500).optional(),
      })
    )
    .min(1, 'At least one customer is required'),
});

// POST /api/targets/plan  (Admin, Supervisor)
// "Assign collection" for a collector's month: set/adjust the expected amount
// for each of their customers. Amounts default to the customer's installment;
// this overrides them (e.g. to add an arrears top-up). The collector's monthly
// target is the sum of these.
targetsRouter.post('/plan', requireAuth, requireRole(Role.ADMIN, Role.SUPERVISOR), async (req, res) => {
  const body = planSchema.parse(req.body);
  const { userId, role } = req.user!;

  const collector = await prisma.user.findUnique({ where: { id: body.collectorId } });
  if (!collector || collector.role !== Role.COLLECTOR) {
    throw new HttpError(400, 'collectorId must reference a valid Collector');
  }
  if (role === Role.SUPERVISOR && collector.supervisorId !== userId) {
    throw new HttpError(403, 'Forbidden: collector is not under your team');
  }

  // Every customer in the plan must belong to this collector.
  const customerIds = body.dues.map((d) => d.customerId);
  const owned = await prisma.customer.findMany({
    where: { id: { in: customerIds }, collectorId: body.collectorId },
    select: { id: true },
  });
  const ownedSet = new Set(owned.map((o) => o.id));
  const stray = customerIds.find((id) => !ownedSet.has(id));
  if (stray) {
    throw new HttpError(400, 'A customer in the plan is not assigned to this collector');
  }

  await prisma.$transaction(
    body.dues.map((d) =>
      prisma.customerMonthlyDue.upsert({
        where: {
          customerId_year_month: { customerId: d.customerId, year: body.year, month: body.month },
        },
        update: { expectedAmount: new Prisma.Decimal(d.expectedAmount), note: d.note },
        create: {
          customerId: d.customerId,
          year: body.year,
          month: body.month,
          expectedAmount: new Prisma.Decimal(d.expectedAmount),
          note: d.note,
          createdById: userId,
        },
      })
    )
  );

  res.status(200).json({ ok: true, count: body.dues.length });
});
