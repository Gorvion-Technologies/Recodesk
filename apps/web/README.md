# RecoDesk Web (Admin Panel)

React + Vite + TypeScript + Tailwind admin panel for the RecoDesk POC.

## Stack
- Vite 5 + React 18 + TypeScript
- React Router v6 (routing + protected routes)
- TanStack Query v5 (server state)
- Axios (HTTP, with JWT interceptor)
- Tailwind CSS 3
- React Hook Form + Zod (forms — used as pages are wired up)
- Lucide React (icons)

## Setup

From the monorepo root:

```bash
# 1. Install all workspace deps (once)
npm install

# 2. Make sure the backend is running on http://localhost:4000
# (see apps/backend/README.md)

# 3. Start the web dev server
cd apps/web
npm run dev
```

Open http://localhost:5173. The Vite dev server proxies `/api` and `/uploads` to the backend automatically, so no CORS configuration is needed during development.

## Folder Structure

```
apps/web/
├── index.html
├── src/
│   ├── api/              Axios client + per-resource functions
│   │   ├── client.ts     Axios instance with auth interceptor
│   │   ├── auth.ts       login, me
│   │   └── dashboard.ts  role-scoped dashboard fetchers
│   ├── auth/
│   │   ├── AuthContext.tsx   Current user state + token persistence
│   │   └── ProtectedRoute.tsx
│   ├── components/
│   │   └── Layout.tsx    Sidebar + main content layout
│   ├── lib/
│   │   └── format.ts     INR currency + date formatting
│   ├── pages/
│   │   ├── Login.tsx       Wired to backend
│   │   ├── Dashboard.tsx   Role-aware, fetches real data
│   │   ├── Users.tsx       Stub
│   │   ├── Customers.tsx   Stub
│   │   └── Collections.tsx Stub
│   ├── App.tsx           Routes
│   ├── main.tsx          Entry
│   ├── types.ts          Shared TypeScript types
│   ├── index.css         Tailwind directives
│   └── vite-env.d.ts
├── tailwind.config.js
├── postcss.config.js
├── vite.config.ts
├── tsconfig.json (+ .app + .node)
├── .env.example
└── package.json
```

## What Works Now
- Login (real auth against backend `/api/auth/login`)
- Token persistence in localStorage
- Auto-validation of saved token on app load (`GET /api/auth/me`)
- Auto sign-out on 401
- Role-aware dashboard with live data:
  - Admin: total customers, total outstanding, today's collection, recent 10
  - Supervisor: assigned customers, today's collection, team total, pending
  - Collector: assigned customers, today's collection, total recovery, pending
- Sidebar navigation filtered by role
- Protected routes with `allowedRoles` enforcement

## What's Stubbed
- Users page (Admin/Supervisor)
- Customers page (all roles)
- Collections page (all roles)

These will be filled in next iteration with full CRUD + assignment + screenshot preview.

## Default POC Users
| Username | Role | Password |
|----------|------|----------|
| admin | ADMIN | password123 |
| supervisor1 | SUPERVISOR | password123 |
| collector1 | COLLECTOR | password123 |
