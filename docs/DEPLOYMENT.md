# Deploy Trackline for online testing

This guide uses **Vercel** for the Next.js application and your existing **Supabase PostgreSQL** database.

> [!IMPORTANT]
> Do not paste passwords or client secrets into GitHub, screenshots, or this document. Add them only to your local `.env` file and Vercel's encrypted Environment Variables screen.

## The whole deployment at a glance

```mermaid
flowchart LR
    U["You and your testers"] -->|HTTPS| V["Trackline on Vercel"]
    V -->|Transaction pooler :6543| S[("Supabase PostgreSQL")]
    V -->|Sign in| G["Google OAuth"]
    V -->|Sign in| H["GitHub OAuth"]
    C["Supabase Cron"] -->|CRON_SECRET| W["Trackline background worker"]
    W --> S
    M["Your computer"] -->|Migrations via session pooler :5432| S
```

## Progress map

Complete these six boxes from top to bottom:

- [ ] **1. Prepare accounts** — Supabase, GitHub, Vercel, and optionally Google/GitHub OAuth
- [ ] **2. Configure database URLs** — session pooler and transaction pooler
- [ ] **3. Apply migrations** — create Trackline's tables in Supabase
- [ ] **4. Deploy to Vercel** — import the repository and add environment variables
- [ ] **5. Connect sign-in and background jobs** — OAuth callbacks and Supabase Cron
- [ ] **6. Test the online application** — health check, project, invitation, issue, and activity

---

## 1 · Prepare your accounts

You need:

| Service | What Trackline uses it for | Required now? |
|---|---|---|
| Supabase | PostgreSQL database and scheduled background processing | Yes |
| GitHub repository | Stores the code Vercel will deploy | Yes |
| Vercel | Hosts the Next.js frontend and backend | Yes |
| Google Cloud OAuth | “Sign in with Google” | Optional |
| GitHub OAuth App | “Sign in with GitHub” | Optional |

Put the `trackline` directory in a **private GitHub repository**. Do not commit `.env`.

---

## 2 · Configure the two Supabase database URLs

Trackline deliberately uses two pooler connections:

| Environment variable | Supabase connection | Port | Used by |
|---|---|---:|---|
| `DATABASE_URL` | Session pooler | `5432` | Migrations from your trusted computer |
| `DATABASE_URL_SERVERLESS` | Transaction pooler | `6543` | The deployed Vercel application |

```mermaid
flowchart TD
    A{"Where will this connection run?"}
    A -->|"Your computer: Prisma migration"| B["DATABASE_URL<br/>Session pooler · 5432"]
    A -->|"Vercel: application request"| C["DATABASE_URL_SERVERLESS<br/>Transaction pooler · 6543"]
```

Copy the template, then replace every placeholder only in `.env`:

```bash
cp .env.example .env
```

Your `.env` should conceptually look like this:

```dotenv
DATABASE_URL="postgresql://SESSION_POOLER_USER:PASSWORD@SESSION_POOLER_HOST:5432/postgres"
DATABASE_URL_SERVERLESS="postgresql://TRANSACTION_POOLER_USER:PASSWORD@TRANSACTION_POOLER_HOST:6543/postgres"
```

> [!TIP]
> In Supabase, open **Project Settings → Database → Connection string**. Select the pooler mode matching the table above. If the password contains special characters, use the exact URL supplied by Supabase.

---

## 3 · Apply the database migrations

From the `trackline` directory, run:

```bash
npm install
npm run db:deploy
```

Expected result: Prisma reports that all migrations were applied successfully.

> [!WARNING]
> Do not run `npm run db:seed` against a database that contains real data. The seed script resets demo records.

---

## 4 · Deploy the application to Vercel

### 4A. Import the repository

1. Sign in to Vercel.
2. Choose **Add New → Project**.
3. Import your private Trackline GitHub repository.
4. Keep the detected **Next.js** framework settings.
5. Do not click Deploy until the variables below are added.

### 4B. Add environment variables

In **Vercel → Project Settings → Environment Variables**, add:

| Name | Value comes from | Secret? |
|---|---|---|
| `DATABASE_URL` | Supabase session pooler | Yes |
| `DATABASE_URL_SERVERLESS` | Supabase transaction pooler | Yes |
| `AUTH_SECRET` | New random value | Yes |
| `CRON_SECRET` | A different random value | Yes |
| `WEBHOOK_SIGNING_SECRET` | Another different random value | Yes |
| `GOOGLE_CLIENT_ID` | Google Cloud OAuth client | No |
| `GOOGLE_CLIENT_SECRET` | Google Cloud OAuth client | Yes |
| `GITHUB_CLIENT_ID` | GitHub OAuth App | No |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth App | Yes |
| `SMTP_HOST` | `smtp.gmail.com` | No |
| `SMTP_PORT` | `465` | No |
| `SMTP_SECURE` | `true` | No |
| `SMTP_USER` | Dedicated Gmail sender address | No |
| `SMTP_PASSWORD` | Google App Password | Yes |
| `EMAIL_FROM` | `Trackline <sender@gmail.com>` | No |

Generate each application secret independently:

```bash
openssl rand -base64 32
```

Run that command three times and use a different result for `AUTH_SECRET`, `CRON_SECRET`, and `WEBHOOK_SIGNING_SECRET`.

> [!CAUTION]
> Never prefix a secret with `NEXT_PUBLIC_`. That prefix exposes the value to browser code.

Now click **Deploy**. Vercel will give you an address similar to:

```text
https://trackline-example.vercel.app
```

In the rest of this guide, that address is called `APP_URL`.

---

## 5 · Connect authentication and background processing

### Google sign-in

In your Google OAuth Web client, add:

| Google setting | Value |
|---|---|
| Authorized JavaScript origin | `APP_URL` |
| Authorized redirect URI | `APP_URL/api/auth/oauth/google/callback` |

Example:

```text
Origin:   https://trackline-example.vercel.app
Redirect: https://trackline-example.vercel.app/api/auth/oauth/google/callback
```

### GitHub sign-in

In your GitHub OAuth App, add:

| GitHub setting | Value |
|---|---|
| Homepage URL | `APP_URL` |
| Authorization callback URL | `APP_URL/api/auth/oauth/github/callback` |

GitHub OAuth Apps accept one callback URL. Use separate localhost and online-test OAuth Apps when you need both environments.

### Background activity

```mermaid
sequenceDiagram
    participant Cron as Supabase Cron
    participant Worker as Trackline worker
    participant DB as PostgreSQL
    Cron->>Worker: POST /api/jobs/process-outbox
    Worker->>Worker: Verify CRON_SECRET
    Worker->>DB: Lease pending events
    Worker->>DB: Create activity and notifications
    Worker-->>Cron: Success
```

1. In Supabase, enable `pg_cron`, `pg_net`, and Vault.
2. Open [`supabase/background.sql`](../supabase/background.sql).
3. Replace the deployment URL and secret placeholders.
4. Run the SQL in **Supabase → SQL Editor**.

The worker uses leases and idempotency, so repeated calls do not duplicate activity or notifications.

---

## 6 · Test the online application

### Server checks

Open these two addresses in your browser:

```text
APP_URL/api/health
APP_URL/api/ready
```

The readiness response must show:

```json
{
  "database": "connected"
}
```

### Feature test

- [ ] Sign in
- [ ] Open **Settings**
- [ ] Create an organization
- [ ] Create a project
- [ ] Invite a test email and copy its invitation link
- [ ] Open the invitation link in a private browser window
- [ ] Create a Story, Task, or Bug
- [ ] Move the issue to **In progress**, **In review**, and **Done**
- [ ] Attach a test case and update its result
- [ ] Confirm **Activity** and **Notifications** update after the worker runs

If every box passes, the online demonstration is ready.

---

## Quick troubleshooting map

```mermaid
flowchart TD
    A["Something does not work"] --> B{"What failed?"}
    B -->|"Vercel build"| C["Check build logs and all environment variable names"]
    B -->|"Database readiness"| D["Check pooler host, port, user, password, and Supabase project status"]
    B -->|"OAuth redirect"| E["Make callback URL exactly match APP_URL"]
    B -->|"Invitations"| F["Confirm the invite email matches the account email"]
    B -->|"Activity or notifications"| G["Check Supabase Cron, Vault secret, and worker response"]
```

| Symptom | First thing to check |
|---|---|
| `P1000 Authentication failed` | Supabase username/password and the selected pooler string |
| Database request times out | Use transaction pooler `:6543` for `DATABASE_URL_SERVERLESS` |
| Google says redirect mismatch | The Google redirect URI must exactly equal `APP_URL/api/auth/oauth/google/callback` |
| GitHub returns to localhost | Update the OAuth App callback or create a separate production OAuth App |
| Activity stays empty | Check that Supabase Cron calls the worker with the same `CRON_SECRET` stored in Vercel |

## Before a public launch

The steps above create a working **test deployment**. Before using Trackline with real organizations:

- Connect a transactional email provider for verification, recovery, and automatic invitation delivery.
- Add rate limiting to authentication and invitation endpoints.
- Configure a custom domain, privacy policy, terms, backups, monitoring, and error reporting.
- Remove or replace demo accounts before storing real organizational data.
