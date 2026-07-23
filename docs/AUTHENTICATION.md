# Authentication

Trackline uses first-party password authentication and opaque sessions.

- Passwords are hashed with Node.js `scrypt` using a unique random salt.
- The browser receives a random session token in an HTTP-only, SameSite=Lax cookie.
- PostgreSQL stores only the SHA-256 hash of that token.
- Sessions expire after 14 days and are revoked during logout.
- Next.js Proxy performs the fast navigation redirect; every data API independently validates the database session.

## Account lifecycle

- Registration creates the user, an owner membership, a starter workspace, a starter project, and default workflow statuses in one transaction.
- On the first successful sign-in, Trackline routes the account through a four-step setup assistant for the owner's profile, organization, first project, and teammate roles. Completing the assistant updates the starter workspace atomically and records `onboardingCompletedAt`.
- Email verification tokens expire after 24 hours and are stored only as hashes.
- Password reset tokens expire after one hour, are single-use, and revoke existing sessions when consumed.
- OAuth sign-in links a verified Google or GitHub identity to an existing email account, or provisions a new account and workspace.

Development responses expose verification/reset links for local testing. Production must deliver those links using a transactional email provider; raw tokens are never stored in PostgreSQL.

## Google OAuth

Create a Web application OAuth client in Google Cloud Console. Configure:

```text
Authorized JavaScript origin: http://localhost:3000
Authorized redirect URI: http://localhost:3000/api/auth/oauth/google/callback
```

For production, add the equivalent HTTPS origin and callback. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the encrypted environment.

## Gmail verification delivery

Password registration creates a single-use verification link that expires after 24 hours. To deliver it through Gmail, enable two-step verification on a dedicated sender account and create a Google App Password. Store the App Password only in the deployment environment—never in Git or a `NEXT_PUBLIC_` variable.

```dotenv
SMTP_HOST="smtp.gmail.com"
SMTP_PORT="465"
SMTP_SECURE="true"
SMTP_USER="trackline.notifications@gmail.com"
SMTP_PASSWORD="GOOGLE_APP_PASSWORD"
EMAIL_FROM="Trackline <trackline.notifications@gmail.com>"
```

After configuration, new registrations receive an HTML email with a **Verify my Trackline account** button. Unverified users can request a fresh link from either the signup confirmation or login screen. Resends are limited to one new token per minute.

## GitHub OAuth

Create an OAuth App under GitHub Developer settings. Configure:

```text
Homepage URL: http://localhost:3000
Authorization callback URL: http://localhost:3000/api/auth/oauth/github/callback
```

Create a separate production OAuth App because a GitHub OAuth App accepts one callback URL. Set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` in the encrypted environment.

Trackline requests only identity scopes: Google `openid email profile`, and GitHub `read:user user:email`. Provider access tokens are used only to retrieve the verified identity and are not stored.

## Development demo

When PostgreSQL is unavailable in development only, `demo@trackline.dev` / `TracklineDemo123!` creates an eight-hour signed demo session. This path is disabled when `NODE_ENV=production`.

## Production setup

Generate independent secrets for authentication and background processing:

```bash
openssl rand -hex 32
```

Set the first as `AUTH_SECRET` and a different value as `CRON_SECRET`. Apply the authentication migration, configure transactional email delivery for verification/recovery links, and seed the initial account before deploying.
