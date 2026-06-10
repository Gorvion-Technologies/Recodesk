# RecoDesk

Loan Recovery Management System - Mobile + Web + Backend.

A POC for managing loan recovery operations across Admin, Supervisors, and Collectors.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Mobile | React Native |
| Web (Admin Panel) | React.js |
| Backend | Node.js + Express |
| Database | PostgreSQL |
| Storage | Cloudflare R2 (or AWS S3) |
| Notifications | Firebase |
| Language | TypeScript (across all apps) |

## Repository Structure

```
reckodesk/
├── apps/
│   ├── mobile/        React Native app (Collector + Supervisor)
│   ├── web/           React.js admin panel
│   └── backend/       Node.js + Express API
├── packages/
│   └── shared/        Shared types, validation, business logic
├── docs/              Requirement documents and specs
├── package.json       Root workspace config
└── README.md
```

## POC Scope (Minimum Feature Set)

The POC will demonstrate only these 5 flows:

1. **Login** for 3 roles (Admin, Supervisor, Collector)
2. **Admin: Add Customer + Assign to Supervisor -> Collector**
3. **Collector: View assigned customers + Add Collection (Cash + UPI with screenshot)**
4. **Auto-calculation of Pending Amount** visible to all 3 roles
5. **Simple Admin Dashboard** (Total Customers, Total Outstanding, Today's Collection)

Out of scope for POC: Retention/Salary module, advanced reports, charts, follow-up dates, multiple loan providers.

## User Roles

- **Admin** - Full control. Creates Supervisors/Collectors, adds customers, assigns them, sees everything.
- **Supervisor** - Manages assigned customers, assigns them to Collectors, sees team collections.
- **Collector** - Works on assigned customers only, records collections, uploads payment proofs.

## Getting Started

### Prerequisites
- Node.js 18+ / npm 9+
- Docker Desktop (for PostgreSQL) — see [docs/DB-Setup.md](docs/DB-Setup.md)

### Quickstart

```bash
# 1. Install all workspace dependencies
npm install

# 2. Start PostgreSQL + pgAdmin (run Docker Desktop first)
docker compose up -d

# 3. Configure backend env
cd apps/backend
cp .env.example .env
# Change JWT_SECRET to any random 16+ char string. DATABASE_URL already matches Docker.

# 4. Run migrations and seed default users
npm run prisma:migrate
npm run db:seed

# 5. Start backend (from apps/backend)
npm run dev
```

Backend will be live at `http://localhost:4000`. Verify with `GET /health`.

**Default users (POC only):** `admin` / `supervisor1` / `collector1` — password `password123` for all.

## Status

- [x] Repository initialized
- [x] Backend scaffolding
- [x] Database schema (Prisma)
- [x] Docker Postgres setup
- [x] Backend route implementations (Auth, Users, Customers, Collections, Dashboard)
- [x] Web admin panel scaffolding (Login + Dashboard wired, rest stubbed)
- [ ] Web admin: Users / Customers / Collections pages
- [ ] Mobile app scaffolding
- [ ] POC features end-to-end
