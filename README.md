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

> Setup steps will be added as each app is scaffolded.

## Status

- [x] Repository initialized
- [ ] Backend scaffolding
- [ ] Database schema
- [ ] Web admin panel scaffolding
- [ ] Mobile app scaffolding
- [ ] POC features
