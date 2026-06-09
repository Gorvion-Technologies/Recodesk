import { Router } from 'express';
import { Role } from '@prisma/client';
import { requireAuth, requireRole } from '../middleware/auth';

export const customersRouter = Router();

// TODO: Implement in next iteration
// POST   /api/customers                       (Admin) - add customer
// GET    /api/customers                       (Role-scoped) - list customers visible to user
// GET    /api/customers/:id                   (Role-scoped, with pending calc)
// PATCH  /api/customers/:id/assign-supervisor (Admin) - assign to supervisor
// PATCH  /api/customers/:id/assign-collector  (Supervisor) - assign to collector under them

customersRouter.get('/', requireAuth, (_req, res) => {
  res.status(501).json({ error: 'Not implemented yet' });
});
