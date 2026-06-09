# Database Setup (Docker)

PostgreSQL runs in Docker. No native Postgres install needed.

## Prerequisites
- Docker Desktop installed and **running** (whale icon in system tray must be solid, not animating)

## One-time Start

From the repo root:

```bash
docker compose up -d
```

This starts:
- **PostgreSQL 16** on `localhost:5432` (user: `postgres`, password: `postgres`, db: `reckodesk`)
- **pgAdmin 4** on `http://localhost:5050` (login: `admin@reckodesk.local` / `admin`)

Data persists in named volumes (`reckodesk_pg_data`, `reckodesk_pgadmin_data`) so it survives container restarts.

## Verify It's Running

```bash
docker compose ps
```

You should see both `reckodesk-postgres` and `reckodesk-pgadmin` as `Up (healthy)`.

## Browse the DB Visually

1. Open `http://localhost:5050` in a browser
2. Click "Add New Server"
3. **General** tab → Name: `RecoDesk Local`
4. **Connection** tab:
   - Host: `postgres` (NOT `localhost` — pgAdmin connects via the Docker network)
   - Port: `5432`
   - Database: `reckodesk`
   - Username: `postgres`
   - Password: `postgres`
5. Save → expand tree → Databases → reckodesk → Schemas → public → Tables

## Connection String for `.env`

The connection string already in `apps/backend/.env.example` matches this Docker setup. Just copy the file and you're done:

```bash
cd apps/backend
cp .env.example .env
# DATABASE_URL is already correct for Docker
# Change JWT_SECRET to any random 16+ char string
```

## Common Commands

```bash
# Stop containers (data preserved)
docker compose stop

# Start again
docker compose start

# Stop + remove containers (data preserved in volumes)
docker compose down

# DESTROY everything including data (fresh start)
docker compose down -v

# View Postgres logs
docker compose logs -f postgres

# Open a psql shell inside the container
docker compose exec postgres psql -U postgres -d reckodesk
```

## Run Migrations & Seed

Once Postgres is running:

```bash
cd apps/backend
npm run prisma:migrate   # Creates tables from prisma/schema.prisma
npm run db:seed          # Inserts admin / supervisor1 / collector1 users
```

## Troubleshooting

| Issue | Fix |
|-------|-----|
| `Cannot connect to the Docker daemon` | Start Docker Desktop manually from Start menu |
| `port 5432 already allocated` | You have another Postgres running. Stop it or change the host port in `docker-compose.yml` (e.g. `"5433:5432"`) and update `DATABASE_URL` |
| Prisma migrate hangs | Verify `docker compose ps` shows postgres as `healthy` |
| pgAdmin won't load | Wait ~30 seconds after `up -d` — pgAdmin takes time to boot |
