# Background jobs and event delivery

Trackline uses PostgreSQL as both its system of record and durable job queue. Redis is not required for this stage.

## Event lifecycle

1. Issue, status, comment, or test-case mutations create an `OutboxEvent` inside the same transaction as the domain change.
2. `POST /api/jobs/process-outbox` claims up to 50 due events using a worker lease.
3. The worker idempotently creates an `AuditLog`, a `Notification` for each eligible project member/watcher, and a `WebhookDelivery` for every matching subscription.
4. Webhook deliveries are signed and sent after the transaction commits.
5. Failed events and deliveries retry with capped exponential backoff. Work stops retrying automatically after five attempts, while the error remains available for operations.

An event actor does not receive a notification for their own action. Reporters, assignees, watchers, and project members are recipients; unique database constraints prevent duplicates if a job is retried.

## Scheduling

Set separate, strong values for `CRON_SECRET` and `WEBHOOK_SIGNING_SECRET`. For local testing:

```bash
npm run jobs:run

# Or test the protected HTTP scheduler endpoint:
curl -X POST http://localhost:3000/api/jobs/process-outbox \
  -H "Authorization: Bearer YOUR_CRON_SECRET"
```

For Supabase, enable Cron and `pg_net`, deploy Trackline to HTTPS, and install [`supabase/background.sql`](../supabase/background.sql). It invokes the worker every minute. Do not expose the worker route without its bearer secret.

## Webhook security and verification

Trackline accepts public HTTPS webhook URLs and rejects local/private IP destinations. Hostnames are resolved again before delivery. Receivers should compute HMAC-SHA256 over the exact raw request body with `WEBHOOK_SIGNING_SECRET`, prefix the hex digest with `sha256=`, and compare it to `X-Trackline-Signature-256` using a constant-time comparison.

Each request also includes:

- `X-Trackline-Event`: event type.
- `X-Trackline-Delivery`: stable delivery ID for receiver-side idempotency.
- `User-Agent: Trackline-Webhooks/1.0`.

Return any HTTP 2xx response to acknowledge a delivery.

## Operations

- Inspect `BackgroundJobRun` for worker health and throughput.
- Inspect `OutboxEvent.lastError` and `WebhookDelivery.lastError` for terminal failures.
- A processing lease older than five minutes is returned to pending automatically.
- Keep the scheduler at one-minute intervals initially. Increase throughput only after measuring queue age and database load.
