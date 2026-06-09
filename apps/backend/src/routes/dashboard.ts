import { Router } from 'express';
import { Role } from '@prisma/client';
import { requireAuth, requireRole } from '../middleware/auth';

export const dashboardRouter = Router();

// TODO: Implement in next iteration
// GET /api/dashboard/admin       - Total customers, total outstanding, today's collection, recent 10
// GET /api/dashboard/supervisor  - Assigned customers, team collections, pending recovery, today's collection
// GET /api/dashboard/collector   - Assigned customers, today's collection, total recovery, pending

dashboardRouter.get('/admin', requireAuth, requireRole(Role.ADMIN), (_req, res) => {
  res.status(501).json({ error: 'Not implemented yet' });
});
