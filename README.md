# Trackline

Trackline is a focused project and issue tracker built with Next.js, TypeScript, and PostgreSQL. It works with either local PostgreSQL or Supabase PostgreSQL.

## Quick start

The UI starts immediately with demonstration data. For a complete local environment with 400 issues, team assignments, audit history, and a verified Story lifecycle, follow [`docs/LOCAL-POSTGRES.md`](docs/LOCAL-POSTGRES.md). For a hosted database, follow [`docs/SUPABASE.md`](docs/SUPABASE.md).

Requirements: Node.js 20.19+ and PostgreSQL 15+ (Supabase recommended, or Docker locally).

```bash
cp .env.example .env
docker compose up -d
npm install
npm run db:migrate -- --name initial
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). When PostgreSQL is unavailable the board automatically uses its complete fallback dataset; after migration and seeding it reads and writes live PostgreSQL records.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Check TypeScript |
| `npm run db:migrate` | Create/apply a development migration |
| `npm run db:generate` | Generate the Prisma client |
| `npm run db:studio` | Browse local database records |
| `npm run db:seed:large-local` | Add the guarded 400-issue local test workspace |
| `npm run test:e2e:local` | Verify Story creation through Done with a passed test case |
| `npm run jobs:run` | Process pending audit, notification, and webhook work once |

Documentation lives in [`docs/`](docs/). Start with [`docs/AUTHENTICATION.md`](docs/AUTHENTICATION.md) for account/OAuth setup, [`docs/BACKGROUND-JOBS.md`](docs/BACKGROUND-JOBS.md) for event processing, and [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for an online test deployment.
