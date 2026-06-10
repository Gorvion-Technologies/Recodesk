import { Router } from 'express';
import { Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../db/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';

export const usersRouter = Router();

const createUserSchema = z.object({
  username: z.string().min(3).max(40).regex(/^[a-zA-Z0-9_.-]+$/),
  password: z.string().min(6),
  fullName: z.string().min(1).max(100),
  role: z.enum([Role.SUPERVISOR, Role.COLLECTOR]),
  supervisorId: z.string().cuid().optional(),
});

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
    select: {
      id: true, username: true, fullName: true, role: true,
      supervisorId: true, createdAt: true,
    },
  });

  res.status(201).json(user);
});

// GET /api/users  (Admin -> all; Supervisor -> own collectors)
usersRouter.get('/', requireAuth, async (req, res) => {
  const requester = req.user!;
  const role = req.query.role as Role | undefined;

  if (requester.role === Role.ADMIN) {
    const users = await prisma.user.findMany({
      where: role ? { role } : undefined,
      select: {
        id: true, username: true, fullName: true, role: true,
        supervisorId: true, createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    return res.json(users);
  }

  if (requester.role === Role.SUPERVISOR) {
    const collectors = await prisma.user.findMany({
      where: { supervisorId: requester.userId, role: Role.COLLECTOR },
      select: {
        id: true, username: true, fullName: true, role: true,
        supervisorId: true, createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    return res.json(collectors);
  }

  throw new HttpError(403, 'Forbidden');
});

// GET /api/users/:id  (Admin only)
usersRouter.get('/:id', requireAuth, requireRole(Role.ADMIN), async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.params.id },
    select: {
      id: true, username: true, fullName: true, role: true,
      supervisorId: true, createdAt: true,
    },
  });
  if (!user) throw new HttpError(404, 'User not found');
  res.json(user);
});
