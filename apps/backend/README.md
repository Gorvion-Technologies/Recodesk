# RecoDesk Backend

Node.js + Express + Prisma + PostgreSQL API server for the RecoDesk POC.

## Stack
- Node.js 18+ / TypeScript
- Express 4
- Prisma ORM + PostgreSQL
- JWT auth (jsonwebtoken)
- Zod for request validation
- Multer for screenshot uploads (POC: local disk; production: Cloudflare R2)

## Setup

```bash
# 1. Install deps (run from monorepo root)
npm install

# 2. Configure environment
cd apps/backend
cp .env.example .env
# Edit .env and set DATABASE_URL + JWT_SECRET

# 3. Run migrations to create tables
npm run prisma:migrate

# 4. Seed default users (admin / supervisor1 / collector1, password: password123)
npm run db:seed

# 5. Start dev server
npm run dev
```

Server runs at `http://localhost:4000`. Health check: `GET /health`.

## Folder Structure

```
apps/backend/
├── prisma/
│   ├── schema.prisma     Database schema
│   └── seed.ts           Default users seeder
├── src/
│   ├── config/env.ts     Validated environment variables
│   ├── db/prisma.ts      Prisma client singleton
│   ├── middleware/
│   │   ├── auth.ts       JWT + role guards
│   │   └── errorHandler.ts
│   ├── routes/
│   │   ├── auth.ts       POST /login, GET /me
│   │   ├── users.ts      User management (Admin)
│   │   ├── customers.ts  Customer CRUD + assignment
│   │   ├── collections.ts Record collections + upload proof
│   │   └── dashboard.ts  Role-scoped dashboard summaries
│   └── server.ts         Express app entry
├── .env.example
├── package.json
└── tsconfig.json
```

## API Surface (POC)

| Method | Path | Role | Status |
|--------|------|------|--------|
| GET | `/health` | public | done |
| POST | `/api/auth/login` | public | done |
| GET | `/api/auth/me` | any | done |
| POST | `/api/users` | Admin | done |
| GET | `/api/users` | Admin (all) / Supervisor (own collectors) | done |
| GET | `/api/users/:id` | Admin | done |
| POST | `/api/customers` | Admin | done |
| GET | `/api/customers` | role-scoped + search | done |
| GET | `/api/customers/:id` | role-scoped + pending summary | done |
| PATCH | `/api/customers/:id/assign-supervisor` | Admin | done |
| PATCH | `/api/customers/:id/assign-collector` | Supervisor | done |
| POST | `/api/collections` | Collector/Supervisor (multipart, screenshot for UPI) | done |
| GET | `/api/collections` | role-scoped | done |
| GET | `/api/dashboard/admin` | Admin | done |
| GET | `/api/dashboard/supervisor` | Supervisor | done |
| GET | `/api/dashboard/collector` | Collector | done |

## Visibility Rules

| Role | Sees customers | Sees collections |
|------|---------------|-------------------|
| Admin | All | All |
| Supervisor | Where `supervisorId = self` | Of own team's customers + own |
| Collector | Where `collectorId = self` | Only own |

## Pending Amount Calculation

For every customer: `pending = originalLoanAmount - SUM(collections.amount)`.
Returned as `originalLoanAmount`, `totalCollected`, `pendingAmount` on each customer payload.
Backend rejects new collections that would push pending below zero.

## Default Seeded Users (POC)

| Username | Role | Password |
|----------|------|----------|
| admin | ADMIN | password123 |
| supervisor1 | SUPERVISOR | password123 |
| collector1 | COLLECTOR | password123 |

> Change these before going to client demo.
