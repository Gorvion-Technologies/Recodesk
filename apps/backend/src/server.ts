// IMPORTANT: import 'express-async-errors' before any route module so the
// patch is applied. Without it, throwing inside an async handler crashes the
// process instead of being routed to errorHandler.
import 'express-async-errors';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { authRouter } from './routes/auth';
import { usersRouter } from './routes/users';
import { customersRouter } from './routes/customers';
import { collectionsRouter } from './routes/collections';
import { dashboardRouter } from './routes/dashboard';
import { targetsRouter } from './routes/targets';
import { nonPaymentsRouter } from './routes/nonPayments';
import { remittancesRouter } from './routes/remittances';

const app = express();

app.use(cors());
app.use(express.json());

// Serve uploaded screenshots (POC only - move to R2/S3 for production)
app.use('/uploads', express.static(path.resolve(env.UPLOAD_DIR)));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'reckodesk-backend', env: env.NODE_ENV });
});

app.use('/api/auth', authRouter);
app.use('/api/users', usersRouter);
app.use('/api/customers', customersRouter);
app.use('/api/collections', collectionsRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/targets', targetsRouter);
app.use('/api/non-payments', nonPaymentsRouter);
app.use('/api/remittances', remittancesRouter);

app.use(notFoundHandler);
app.use(errorHandler);

app.listen(env.PORT, () => {
  console.log(`[reckodesk-backend] listening on http://localhost:${env.PORT}`);
});
