# Supabase setup

## 1. Create and secure the database

Create a Supabase project, then rotate the database password if it has ever been copied into source control, chat, screenshots, or an example file.

For Prisma, Supabase recommends a dedicated database role. Run the role/grant statements from Supabase's Prisma guide in the SQL Editor, using a generated password stored in a password manager.

## 2. Configure connections

Copy `.env.example` to `.env` and replace the placeholders.

- Local development or a persistent server: use the Supavisor session pooler on port `5432`.
- Serverless production runtime: use the transaction pooler on port `6543`.
- Migrations: use the session pooler or direct connection.

Percent-encode reserved characters in passwords used inside URLs. Never commit `.env`.

## 3. Create and seed Trackline

```bash
npm run db:generate
npm run db:migrate -- --name initial
npm run db:seed
npm run dev
```

The seed is deliberately repeatable for demonstration environments: it replaces Trackline demo records with Acme Studio, five members, an active sprint, four statuses, and seven issues. Do not run it against a database containing real data.

Visit `/api/demo`. A response with `"source":"postgres"` confirms the database is connected. `"source":"fallback"` means Trackline could not reach a seeded project and is showing embedded demonstration data.

## 4. Background processing without Redis

Trackline writes issue side effects into `OutboxEvent` in the same transaction as issue changes. `POST /api/jobs/process-outbox` processes up to 50 pending events and requires `Authorization: Bearer <CRON_SECRET>`.

For Supabase-hosted scheduling:

1. Enable the Cron (`pg_cron`) and `pg_net` extensions.
2. Deploy Trackline to a reachable HTTPS URL.
3. Set the same strong `CRON_SECRET` in the deployment environment.
4. Replace placeholders in `supabase/background.sql` and run it in the SQL Editor.
5. Monitor runs in Supabase Dashboard → Integrations → Cron.

The worker creates idempotent audit records and in-app notifications, queues signed webhook deliveries, retries failures, and records each run. Run it once after seeding to materialize the demo events:

```bash
curl -X POST http://localhost:3000/api/jobs/process-outbox \
  -H "Authorization: Bearer YOUR_CRON_SECRET"
```

Set `WEBHOOK_SIGNING_SECRET` before creating webhook subscriptions. See [`BACKGROUND-JOBS.md`](BACKGROUND-JOBS.md) for delivery headers, retries, and operations.

## 5. Deployment checklist

- Keep `DATABASE_URL` as the session-pooler migration URL and configure `DATABASE_URL_SERVERLESS` with the transaction-pooler URL on serverless hosting.
- Configure `CRON_SECRET` as an encrypted secret.
- Apply migrations before switching production traffic.
- Run the seed only for a disposable demo environment.
- Confirm `/api/health` and `/api/demo` after deployment.
- Confirm unauthorized worker calls return HTTP 401.
- Confirm `/api/ready` reports a connected database.
