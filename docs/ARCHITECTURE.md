# Trackline architecture

## Decision

Trackline begins as a modular monolith. Next.js owns the React frontend, server rendering, Route Handler APIs, and application services. PostgreSQL is the system of record; Redis is not required.

```mermaid
flowchart LR
  Browser --> Next[Next.js application]
  Next --> UI[App Router UI]
  Next --> API[Route Handler API]
  API --> Domain[Domain services and policies]
  Domain --> Prisma[Prisma ORM]
  Prisma --> PG[(PostgreSQL)]
  Domain --> Outbox[(Outbox events)]
  Outbox --> Worker[Scheduled background worker]
  Worker --> Audit[(Audit log)]
  Worker --> Notify[(Notifications)]
  Worker --> Webhooks[Signed webhooks]
```

## Boundaries

- `src/app`: pages and HTTP endpoints only.
- `src/lib`: database, validation, and later authorization/domain services.
- `prisma`: data model, migrations, and seed data.
- `docs`: durable product and engineering decisions.

Business rules should move into domain services as each feature grows. Route handlers validate HTTP input, call those services, and serialize results.

## Data and consistency

- Every project belongs to an organization.
- Project issue numbers are allocated transactionally.
- Issue changes append activity records.
- Side effects are represented by transactional outbox records.
- Optimistic concurrency uses the issue `version` column.
- Organization, project, issue, comment, test-case, activity, notification, and webhook access is tenant-filtered server-side.
- First-login onboarding updates the owner profile, starter organization, starter project, memberships, and invitations in one database transaction. Existing workspaces are compatibility-backfilled as complete.

## Background processing

Issue mutations write an `OutboxEvent` in the same database transaction. The secret-protected worker claims records with a lease, materializes idempotent audit/notification/webhook records, and retries failed work with capped exponential backoff. `BackgroundJobRun` records each execution and stale leases are recovered automatically. This provides durable processing without Redis; see [BACKGROUND-JOBS.md](BACKGROUND-JOBS.md).

## Growth path

Use PostgreSQL full-text search and database-backed jobs first. Add dedicated search, queues, caching, or extracted services only after measured load requires them. The first likely extraction points are notifications, search indexing, and automation execution.
