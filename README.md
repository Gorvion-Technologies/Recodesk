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

Out of scope for the original POC: multiple loan providers, push notifications.

### Recovery modules (added)

Three operational modules build on the POC:

1. **Targets & Performance** (`/performance`) — assign each collector a monthly
   target, then track collected vs. shortfall, which assigned customers paid vs.
   didn't, and record the **reason** a customer didn't pay (per month).
2. **Cash Handovers & Advances** (`/remittances`) — log how much a collector
   collected, handed over to the org, and **retained as an advance** (to be
   deducted from a future salary). Per-collector ledger with a PENDING →
   RECOVERED workflow.
3. **Date / month filters + exports** — every module (Customers, Collections,
   Performance, Handovers) supports date-range or month filters and one-click
   **CSV and PDF** export of the filtered data.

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
# Optional demo data:
npm run db:seed-sample    # supervisors, collectors, customers, collections
npm run db:seed-modules   # monthly targets, non-payment reasons, handovers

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
- [x] Web admin: Users / Customers / Collections pages
- [x] Targets & Performance module (targets, paid/unpaid, non-payment reasons)
- [x] Cash Handovers & Advances module (salary-advance ledger)
- [x] Date/month filters + CSV & PDF export across modules
- [ ] Mobile app scaffolding
- [ ] POC features end-to-end
