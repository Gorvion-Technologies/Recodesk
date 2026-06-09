import { Router } from 'express';
import { Role } from '@prisma/client';
import { requireAuth, requireRole } from '../middleware/auth';

export const collectionsRouter = Router();

// TODO: Implement in next iteration
// POST   /api/collections          (Collector/Supervisor) - record collection, accepts multipart for UPI screenshot
// GET    /api/collections          (Role-scoped) - list collections visible to user
// GET    /api/customers/:id/collections  (Role-scoped) - history for a customer

collectionsRouter.get('/', requireAuth, (_req, res) => {
  res.status(501).json({ error: 'Not implemented yet' });
});
