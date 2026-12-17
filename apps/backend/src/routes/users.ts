import { Router } from 'express';
import { Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../db/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';

export const usersRouter = Router();

// Fields returned for a user, plus the supervisor relation used to derive
// "reports to". Reporting chain: a Collector reports to their Supervisor, a
// Supervisor reports to the Admin by default, and the Admin reports to no one.
const userSelect = {
  id: true,
  username: true,
  fullName: true,
  role: true,
  supervisorId: true,
  createdAt: true,
  supervisor: { select: { id: true, fullName: true, role: true } },
} as const;

type ReportsTo = { id: string; fullName: string; role: Role } | null;

// The Admin a Supervisor reports to "by default" is the earliest-created Admin.
async function getDefaultAdmin(): Promise<ReportsTo> {
  return prisma.user.findFirst({
    where: { role: Role.ADMIN },
    orderBy: { createdAt: 'asc' },
    select: { id: true, fullName: true, role: true },
  });
}

// Replaces the raw `supervisor` relation with a derived `reportsTo` target.
function withReportsTo<
  T extends { role: Role; supervisor?: { id: string; fullName: string; role: Role } | null }
>(user: T, defaultAdmin: ReportsTo): Omit<T, 'supervisor'> & { reportsTo: ReportsTo } {
  const { supervisor, ...rest } = user;
  let reportsTo: ReportsTo = null;
  if (user.role === Role.COLLECTOR) reportsTo = supervisor ?? null;
  else if (user.role === Role.SUPERVISOR) reportsTo = defaultAdmin;
  return { ...rest, reportsTo };
}

const createUserSchema = z.object({
  username: z.string().min(3).max(40).regex(/^[a-zA-Z0-9_.-]+$/),
  password: z.string().min(6),
  fullName: z.string().min(1).max(100),
  role: z.enum([Role.SUPERVISOR, Role.COLLECTOR]),
  supervisorId: z.string().cuid().optional(),
});

const reassignSupervisorSchema = z.object({ supervisorId: z.string().cuid('Invalid supervisor') });

// POST /api/users  (Admin) - create supervisor or collector
usersRouter.post('/', requireAuth, requireRole(Role.ADMIN), async (req, res) => {
  const body = createUserSchema.parse(req.body);

  if (body.role === Role.COLLECTOR) {
    if (!body.supervisorId) {
      throw new HttpError(400, 'supervisorId is required when creating a collector');
    }
    const supervisor = await prisma.user.findUnique({ where: { id: body.supervisorId } });
    if (!supervisor || supervisor.role !== Role.SUPERVISOR) {
      throw new HttpError(400, 'supervisorId does not refer to a valid Supervisor');
    }
  } else if (body.supervisorId) {
    throw new HttpError(400, 'supervisorId should not be provided for non-collector roles');
  }

  const existing = await prisma.user.findUnique({ where: { username: body.username } });
  if (existing) throw new HttpError(409, 'Username already taken');

  const passwordHash = await bcrypt.hash(body.password, 10);
  const user = await prisma.user.create({
    data: {
      username: body.username,
      passwordHash,
      fullName: body.fullName,
      role: body.role,
      supervisorId: body.role === Role.COLLECTOR ? body.supervisorId : null,
    },
    select: userSelect,
  });

  const defaultAdmin = user.role === Role.SUPERVISOR ? await getDefaultAdmin() : null;
  res.status(201).json(withReportsTo(user, defaultAdmin));
});

// GET /api/users  (Admin -> all; Supervisor -> own collectors)
usersRouter.get('/', requireAuth, async (req, res) => {
  const requester = req.user!;
  const role = req.query.role as Role | undefined;

  if (requester.role === Role.ADMIN) {
    const [users, defaultAdmin] = await Promise.all([
      prisma.user.findMany({
        where: role ? { role } : undefined,
        select: userSelect,
        orderBy: { createdAt: 'desc' },
      }),
      getDefaultAdmin(),
    ]);
    return res.json(users.map((u) => withReportsTo(u, defaultAdmin)));
  }

  if (requester.role === Role.SUPERVISOR) {
    // A supervisor only sees their own collectors, who all report to them.
    const collectors = await prisma.user.findMany({
      where: { supervisorId: requester.userId, role: Role.COLLECTOR },
      select: userSelect,
      orderBy: { createdAt: 'desc' },
    });
    return res.json(collectors.map((u) => withReportsTo(u, null)));
  }

  throw new HttpError(403, 'Forbidden');
});

// GET /api/users/:id  (Admin only)
usersRouter.get('/:id', requireAuth, requireRole(Role.ADMIN), async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.params.id },
    select: userSelect,
  });
  if (!user) throw new HttpError(404, 'User not found');
  const defaultAdmin = user.role === Role.SUPERVISOR ? await getDefaultAdmin() : null;
  res.json(withReportsTo(user, defaultAdmin));
});

// PATCH /api/users/:id/supervisor  (Admin) — move a Collector to a different
// Supervisor. The collector's customers move with them so the
// supervisor -> collector -> customer chain stays consistent.
usersRouter.patch('/:id/supervisor', requireAuth, requireRole(Role.ADMIN), async (req, res) => {
  const { supervisorId } = reassignSupervisorSchema.parse(req.body);
  const collectorId = req.params.id;

  const collector = await prisma.user.findUnique({ where: { id: collectorId } });
  if (!collector) throw new HttpError(404, 'User not found');
  if (collector.role !== Role.COLLECTOR) {
    throw new HttpError(400, 'Only collectors can be reassigned to a supervisor');
  }

  const supervisor = await prisma.user.findUnique({ where: { id: supervisorId } });
  if (!supervisor || supervisor.role !== Role.SUPERVISOR) {
    throw new HttpError(400, 'supervisorId must reference a valid Supervisor');
  }

  const [updated] = await prisma.$transaction([
    prisma.user.update({ where: { id: collectorId }, data: { supervisorId }, select: userSelect }),
    prisma.customer.updateMany({ where: { collectorId }, data: { supervisorId } }),
  ]);

  // A collector reports to its supervisor, so the admin fallback is irrelevant here.
  res.json(withReportsTo(updated, null));
});

// DELETE /api/users/:id  (Admin only)
// Blocks deletion when there are dependent records to keep financial history intact.
// The admin needs to reassign first.
usersRouter.delete('/:id', requireAuth, requireRole(Role.ADMIN), async (req, res) => {
  const id = req.params.id;
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new HttpError(404, 'User not found');
  if (user.role === Role.ADMIN) {
    throw new HttpError(400, 'Admin users cannot be deleted');
  }

  const [collectorsCount, supervisedCustomersCount, collectedCustomersCount, collectionsCount] =
    await Promise.all([
      prisma.user.count({ where: { supervisorId: id } }),
      prisma.customer.count({ where: { supervisorId: id } }),
      prisma.customer.count({ where: { collectorId: id } }),
      prisma.collection.count({ where: { collectedById: id } }),
    ]);

  const blockers: string[] = [];
  if (collectorsCount > 0) {
    blockers.push(`${collectorsCount} collector(s) reporting to this supervisor`);
  }
  if (supervisedCustomersCount > 0) {
    blockers.push(`${supervisedCustomersCount} customer(s) assigned as supervisor`);
  }
  if (collectedCustomersCount > 0) {
    blockers.push(`${collectedCustomersCount} customer(s) assigned as collector`);
  }
  if (collectionsCount > 0) {
    blockers.push(`${collectionsCount} collection record(s) (cannot be removed for audit)`);
  }

  if (blockers.length > 0) {
    throw new HttpError(
      409,
      `Cannot delete ${user.fullName}: ${blockers.join('; ')}. Reassign or resolve these first.`
    );
  }

  await prisma.user.delete({ where: { id } });
  res.status(204).send();
});
