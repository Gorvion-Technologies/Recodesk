import { Router, Request } from 'express';
import { Prisma, RemittanceStatus, Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import { parseDateRange } from '../utils/period';
import { ExportColumn, fmtAmount, parseFormat, sendCsv, sendPdf } from '../utils/export';

export const remittancesRouter = Router();

const createSchema = z.object({
  collectorId: z.string().cuid('Invalid collector'),
  collectedAmount: z.coerce.number().positive('Collected amount must be greater than 0'),
  handedOverAmount: z.coerce.number().nonnegative('Handed-over amount must be 0 or more'),
  remittedAt: z.coerce.date().optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
  note: z.string().max(500).optional(),
});

const recoverSchema = z.object({ note: z.string().max(500).optional() });

// Build a role-scoped where clause for listing/aggregating remittances.
function scopedWhere(req: Request): Prisma.RemittanceWhereInput {
  const { userId, role } = req.user!;
  const where: Prisma.RemittanceWhereInput = {};

  if (role === Role.COLLECTOR) {
    where.collectorId = userId;
  } else if (role === Role.SUPERVISOR) {
    where.collector = { supervisorId: userId };
  } else {
    if (req.query.supervisorId) where.collector = { supervisorId: req.query.supervisorId as string };
  }

  if (role !== Role.COLLECTOR && req.query.collectorId) {
    where.collectorId = req.query.collectorId as string;
  }
  if (req.query.status && Object.values(RemittanceStatus).includes(req.query.status as RemittanceStatus)) {
    where.status = req.query.status as RemittanceStatus;
  }

  const { range } = parseDateRange(req.query as Record<string, unknown>);
  if (range) where.remittedAt = { gte: range.gte, lt: range.lt };

  return where;
}

const remittanceInclude = {
  collector: {
    select: { id: true, fullName: true, username: true, supervisor: { select: { fullName: true } } },
  },
} as const;

// POST /api/remittances  (Admin, Supervisor) — record a cash handover.
remittancesRouter.post('/', requireAuth, requireRole(Role.ADMIN, Role.SUPERVISOR), async (req, res) => {
  const body = createSchema.parse(req.body);
  const { userId, role } = req.user!;

  const collector = await prisma.user.findUnique({ where: { id: body.collectorId } });
  if (!collector || collector.role !== Role.COLLECTOR) {
    throw new HttpError(400, 'collectorId must reference a valid Collector');
  }
  if (role === Role.SUPERVISOR && collector.supervisorId !== userId) {
    throw new HttpError(403, 'Forbidden: collector is not under your team');
  }

  const collected = new Prisma.Decimal(body.collectedAmount);
  const handedOver = new Prisma.Decimal(body.handedOverAmount);
  if (handedOver.gt(collected)) {
    throw new HttpError(400, 'Handed-over amount cannot exceed collected amount');
  }
  const retained = collected.minus(handedOver);

  const when = body.remittedAt ?? new Date();
  const year = body.year ?? when.getFullYear();
  const month = body.month ?? when.getMonth() + 1;

  const remittance = await prisma.remittance.create({
    data: {
      collectorId: body.collectorId,
      year,
      month,
      collectedAmount: collected,
      handedOverAmount: handedOver,
      retainedAmount: retained,
      note: body.note,
      remittedAt: when,
      createdById: userId,
    },
    include: remittanceInclude,
  });

  res.status(201).json(remittance);
});

// GET /api/remittances  (role-scoped list)
remittancesRouter.get('/', requireAuth, async (req, res) => {
  const where = scopedWhere(req);
  const remittances = await prisma.remittance.findMany({
    where,
    include: remittanceInclude,
    orderBy: { remittedAt: 'desc' },
    take: 500,
  });
  res.json(remittances);
});

// GET /api/remittances/summary — per-collector advance ledger + totals.
remittancesRouter.get('/summary', requireAuth, async (req, res) => {
  const where = scopedWhere(req);
  const remittances = await prisma.remittance.findMany({ where, include: remittanceInclude });

  const byCollector = new Map<
    string,
    {
      collectorId: string;
      collectorName: string;
      supervisorName: string | null;
      collected: Prisma.Decimal;
      handedOver: Prisma.Decimal;
      retained: Prisma.Decimal;
      outstanding: Prisma.Decimal; // retained still PENDING
      recovered: Prisma.Decimal;
      count: number;
    }
  >();

  for (const r of remittances) {
    let row = byCollector.get(r.collectorId);
    if (!row) {
      row = {
        collectorId: r.collectorId,
        collectorName: r.collector.fullName,
        supervisorName: r.collector.supervisor?.fullName ?? null,
        collected: new Prisma.Decimal(0),
        handedOver: new Prisma.Decimal(0),
        retained: new Prisma.Decimal(0),
        outstanding: new Prisma.Decimal(0),
        recovered: new Prisma.Decimal(0),
        count: 0,
      };
      byCollector.set(r.collectorId, row);
    }
    row.collected = row.collected.plus(r.collectedAmount);
    row.handedOver = row.handedOver.plus(r.handedOverAmount);
    row.retained = row.retained.plus(r.retainedAmount);
    row.count += 1;
    if (r.status === RemittanceStatus.PENDING) {
      row.outstanding = row.outstanding.plus(r.retainedAmount);
    } else {
      row.recovered = row.recovered.plus(r.retainedAmount);
    }
  }

  const rows = Array.from(byCollector.values())
    .sort((a, b) => a.collectorName.localeCompare(b.collectorName))
    .map((r) => ({
      collectorId: r.collectorId,
      collectorName: r.collectorName,
      supervisorName: r.supervisorName,
      collected: r.collected.toFixed(2),
      handedOver: r.handedOver.toFixed(2),
      retained: r.retained.toFixed(2),
      outstanding: r.outstanding.toFixed(2),
      recovered: r.recovered.toFixed(2),
      count: r.count,
    }));

  const totals = rows.reduce(
    (acc, r) => ({
      collected: acc.collected.plus(r.collected),
      handedOver: acc.handedOver.plus(r.handedOver),
      retained: acc.retained.plus(r.retained),
      outstanding: acc.outstanding.plus(r.outstanding),
      recovered: acc.recovered.plus(r.recovered),
    }),
    {
      collected: new Prisma.Decimal(0),
      handedOver: new Prisma.Decimal(0),
      retained: new Prisma.Decimal(0),
      outstanding: new Prisma.Decimal(0),
      recovered: new Prisma.Decimal(0),
    }
  );

  res.json({
    rows,
    totals: {
      collected: totals.collected.toFixed(2),
      handedOver: totals.handedOver.toFixed(2),
      retained: totals.retained.toFixed(2),
      outstanding: totals.outstanding.toFixed(2),
      recovered: totals.recovered.toFixed(2),
    },
  });
});

// GET /api/remittances/export?format=csv|pdf
remittancesRouter.get('/export', requireAuth, async (req, res) => {
  const where = scopedWhere(req);
  const rows = await prisma.remittance.findMany({
    where,
    include: remittanceInclude,
    orderBy: { remittedAt: 'desc' },
  });
  const format = parseFormat(req.query.format);
  const { label } = parseDateRange(req.query as Record<string, unknown>);

  type Row = (typeof rows)[number];
  const columns: ExportColumn<Row>[] = [
    { header: 'Date', get: (r) => r.remittedAt.toLocaleDateString('en-IN'), width: 0.9 },
    { header: 'Collector', get: (r) => r.collector.fullName, width: 1.4 },
    { header: 'Supervisor', get: (r) => r.collector.supervisor?.fullName ?? '-', width: 1.2 },
    { header: 'Collected', get: (r) => fmtAmount(r.collectedAmount), align: 'right' },
    { header: 'Handed Over', get: (r) => fmtAmount(r.handedOverAmount), align: 'right' },
    { header: 'Retained', get: (r) => fmtAmount(r.retainedAmount), align: 'right' },
    { header: 'Status', get: (r) => r.status, width: 0.8 },
    { header: 'Note', get: (r) => r.note ?? '', width: 1.6 },
  ];

  if (format === 'csv') return sendCsv(res, 'remittances', columns, rows);

  const tCollected = rows.reduce((s, r) => s.plus(r.collectedAmount), new Prisma.Decimal(0));
  const tHanded = rows.reduce((s, r) => s.plus(r.handedOverAmount), new Prisma.Decimal(0));
  const tRetained = rows.reduce((s, r) => s.plus(r.retainedAmount), new Prisma.Decimal(0));

  return sendPdf(res, {
    filename: 'remittances',
    title: 'Cash Handovers & Advances',
    subtitle: label,
    columns,
    rows,
    totals: ['', 'Total', '', tCollected.toFixed(2), tHanded.toFixed(2), tRetained.toFixed(2), '', ''],
  });
});

// PATCH /api/remittances/:id/recover  (Admin, Supervisor) — mark as deducted.
remittancesRouter.patch(
  '/:id/recover',
  requireAuth,
  requireRole(Role.ADMIN, Role.SUPERVISOR),
  async (req, res) => {
    const { note } = recoverSchema.parse(req.body ?? {});
    const { userId, role } = req.user!;

    const remittance = await prisma.remittance.findUnique({
      where: { id: req.params.id },
      include: { collector: { select: { supervisorId: true } } },
    });
    if (!remittance) throw new HttpError(404, 'Remittance not found');
    if (role === Role.SUPERVISOR && remittance.collector.supervisorId !== userId) {
      throw new HttpError(403, 'Forbidden: collector is not under your team');
    }
    if (remittance.status === RemittanceStatus.RECOVERED) {
      throw new HttpError(409, 'This advance is already recovered');
    }

    const updated = await prisma.remittance.update({
      where: { id: remittance.id },
      data: { status: RemittanceStatus.RECOVERED, recoveredAt: new Date(), recoveredNote: note },
      include: remittanceInclude,
    });
    res.json(updated);
  }
);
