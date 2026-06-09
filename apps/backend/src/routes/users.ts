import { Router } from 'express';
import { Role } from '@prisma/client';
import { requireAuth, requireRole } from '../middleware/auth';

export const usersRouter = Router();

// TODO: Implement in next iteration
// POST   /api/users               (Admin only) - create supervisor or collector
// GET    /api/users               (Admin) - list all; (Supervisor) - list own collectors
// GET    /api/users/:id           (Admin)
// PATCH  /api/users/:id           (Admin)
// DELETE /api/users/:id           (Admin)

usersRouter.get('/', requireAuth, requireRole(Role.ADMIN, Role.SUPERVISOR), (_req, res) => {
  res.status(501).json({ error: 'Not implemented yet' });
});
