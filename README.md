# Poste Insight

A monitoring platform for La Poste Tunisienne's post offices: performance
dashboards, demand forecasts, and automatic anomaly alerts, so office
managers and administrators can see how offices are doing, anticipate
demand, and catch unusual activity early.

This repo covers the web application side: auth, user management, dashboards, anomaly alerts, and
the backend that ties it all together.

See [`docs/base-docs/project-description.md`](docs/base-docs/project-description.md)
for the full business context.

## Stack

- **Backend** — Node.js, Express, Prisma + PostgreSQL, Zod, Argon2id, JWT
- **Frontend** — React, Ant Design, TanStack Query, Vite
- **Mock BI/ML API** — stands in for the real Data Warehouse API (swappable
  via one env var once the real one exists)
- **Orchestration** — Docker Compose

## Project structure

```
backend/        Express API — auth, users, KPI/anomaly ingestion, business logic
frontend/       React app — dashboards, users, anomalies UI
mock-bi-api/    Simulated BI/ML API (canned + generated data)
docs/           Planning, modelling (use cases, class diagrams, backlog), conventions, changelog
```

## Getting started

```bash
cp .env.example .env
# fill in real values — see the comments in .env.example for what each one backs
docker compose build
docker compose run --rm mock-bi-api npm run generate:all
docker compose up -d
docker compose exec backend npx prisma migrate deploy
docker compose restart backend
```

Two one-time steps on a fresh clone, both only needed once:

- `generate:all` produces `mock-bi-api/src/data/{bureaus,kpis,anomalies}.json`.
- `prisma migrate deploy` applies the DB schema — the dev database doesn't
  auto-migrate on its own, against a fresh Postgres volume.

- Frontend: [http://localhost:5173](http://localhost:5173)
- Backend API: [http://localhost:4000](http://localhost:4000)
- Mailpit (dev inbox for outgoing emails): [http://localhost:8025](http://localhost:8025)

A bootstrap Administrator account is created automatically on first startup
from `ADMIN_EMAIL`/`ADMIN_PASSWORD` in `.env`.

## Development

Each package (`backend/`, `frontend/`, `mock-bi-api/`) has its own scripts:

```bash
npm run dev        # local dev server
npm run test       # unit/integration tests
npm run lint        # eslint
npm run typecheck   # tsc --noEmit
npm run verify       # typecheck + lint + build
```

Backend/mock-bi-api tests need the real stack running (Postgres, Mailpit,
mock-bi-api) — run them inside the containers:

```bash
docker compose exec backend npm test
```

## Docs

- [`docs/base-docs/modules.md`](docs/base-docs/modules.md) — design for every module
- [`docs/base-docs/API-CONTRACT.md`](docs/base-docs/API-CONTRACT.md) — the BI/ML API's data contract
- [`docs/base-docs/conventions.md`](docs/base-docs/conventions.md) — naming, layering, centralized values
- [`docs/base-docs/changelog.md`](docs/base-docs/changelog.md) — what shipped, when, and why
- [`docs/modelling/`](docs/modelling/) — use case diagrams, class diagrams, product backlog