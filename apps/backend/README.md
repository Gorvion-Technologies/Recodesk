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
| GET | `/health` | public | implemented |
| POST | `/api/auth/login` | public | implemented |
| GET | `/api/auth/me` | any | implemented |
| GET/POST | `/api/users` | Admin/Supervisor | stub |
| GET/POST | `/api/customers` | role-scoped | stub |
| PATCH | `/api/customers/:id/assign-supervisor` | Admin | stub |
| PATCH | `/api/customers/:id/assign-collector` | Supervisor | stub |
| GET/POST | `/api/collections` | role-scoped | stub |
| GET | `/api/dashboard/admin` | Admin | stub |
| GET | `/api/dashboard/supervisor` | Supervisor | stub |
| GET | `/api/dashboard/collector` | Collector | stub |

Stubs return `501 Not Implemented` until the route is wired up.

## Default Seeded Users (POC)

| Username | Role | Password |
|----------|------|----------|
| admin | ADMIN | password123 |
| supervisor1 | SUPERVISOR | password123 |
| collector1 | COLLECTOR | password123 |

> Change these before going to client demo.
