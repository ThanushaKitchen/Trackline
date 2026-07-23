# Trackline HTTP API

All endpoints return JSON. Errors use `{ "error": string, "details"?: object }`.

## Authentication

`POST /api/auth/login` verifies a password and sets a secure HTTP-only session cookie.

`GET /api/auth/session` returns the signed-in user.

`POST /api/auth/logout` revokes the database session and clears the cookie.

`POST /api/auth/register` creates an account and starter workspace.

`GET /api/auth/verify-email?token=...` verifies a new email address.

`POST /api/auth/forgot-password` creates a time-limited recovery token.

`POST /api/auth/reset-password` consumes a recovery token, changes the password, and revokes prior sessions.

`GET /api/auth/oauth/{google|github}/start` begins OAuth authorization; the corresponding callback validates state, retrieves a verified identity, links/provisions the account, and creates a Trackline session.

Except for health, authentication, and the secret-protected background worker, APIs require a valid server-side session.

## First-login onboarding

`GET /api/onboarding` returns the signed-in owner's starter profile, organization, and first project. It also reports whether setup was already completed.

`POST /api/onboarding` saves the owner's job title, company details, project name/key, and up to 20 teammates with separate organization and project roles. The update is atomic: existing accounts are added immediately, unknown emails receive secure seven-day invitation links, and onboarding is marked complete only when the entire setup succeeds.

## Health

`GET /api/health`

## Demonstration board

`GET /api/demo?projectId=<id>` returns the selected project board from PostgreSQL. An explicitly requested missing or unauthorized project returns `404`; without a project ID, Trackline selects the first accessible project. It returns the embedded demo board only when the database is unavailable so presentations remain usable.

## Projects

`GET /api/projects?organizationId=<id>` lists projects.

`POST /api/projects` creates a project and its four default statuses.

```json
{ "organizationId": "...", "name": "Platform", "key": "PLAT", "description": "Platform work" }
```

## Organizations and team members

`GET|POST /api/organizations` lists the current user's workspaces or creates a new organization.

`PATCH /api/organizations/{id}` changes an organization name. Owner or administrator access is required.

`GET|POST /api/organizations/{id}/members` lists members/pending invitations or bulk-adds up to 50 email addresses. Existing Trackline users are added immediately; other addresses receive secure seven-day invitation links in the response.

`PATCH|DELETE /api/organizations/{id}/members/{userId}` changes organization roles or removes membership. The last owner cannot be removed or downgraded.

`GET|POST /api/invitations/{token}` reads or accepts an invitation. The signed-in account email must match the invited address, and the configured project role is applied when the invitation is accepted.

## Issues

`GET /api/issues?projectId=<id>` lists issues in board order.

`POST /api/issues` creates an issue, an activity entry, and an outbox event atomically. It accepts optional `parentId` and `dueDate` (`YYYY-MM-DD`). Parent types are validated as Epic → Story → Task → Bug.

```json
{ "projectId": "...", "title": "Improve search", "type": "STORY", "priority": "HIGH" }
```

The authenticated account is always recorded as reporter and activity actor. Client-supplied user IDs are not trusted for audit attribution.

`GET /api/issues/{id}` returns issue details, activity, and linked test cases.

`PATCH /api/issues/{id}` updates summary, description, type, priority, workflow status, assignee, hierarchy parent, deadline, and points using optimistic concurrency. Moving a parent to Done returns `422` until its direct child issues are complete.

`PATCH /api/issues/{id}/transition` changes workflow status using optimistic concurrency. The same unfinished-child completion guard applies.

`DELETE /api/issues/{id}` removes an issue and its linked test cases.

`GET|POST /api/issues/{id}/comments` lists or adds issue comments. Commenting automatically watches the issue and emits a background event.

`GET|PUT|DELETE /api/issues/{id}/watch` reads, enables, or removes the current user's issue watch.

## Activity and notifications

`GET /api/activity?projectId=<id>` returns the durable project audit feed. `issueId` can be used instead.

`GET /api/notifications` returns the current user's notifications and unread count.

`PATCH /api/notifications` marks one notification (`{ "id": "..." }`) or all (`{ "all": true }`) as read.

## Webhooks

`GET|POST /api/webhooks` lists or creates tenant-scoped webhook subscriptions. Supported events are `issue.created`, `issue.updated`, `issue.transitioned`, `comment.created`, and `test-case.created`.

`PATCH|DELETE /api/webhooks/{id}` enables/disables or removes a subscription. Production endpoints must be public HTTPS destinations. Deliveries include `X-Trackline-Event`, `X-Trackline-Delivery`, and an HMAC-SHA256 `X-Trackline-Signature-256` header.

## Test cases

`GET /api/issues/{id}/test-cases` lists QA coverage for an issue.

`POST /api/issues/{id}/test-cases` links a test case with preconditions, ordered steps, expected result, and execution status.

`PATCH /api/test-cases/{id}` records `DRAFT`, `READY`, `PASSED`, `FAILED`, or `BLOCKED`.

Authentication and organization-scoped authorization are required before exposing these endpoints outside a trusted development environment.

## Background jobs

`POST /api/jobs/process-outbox` claims pending outbox events, builds audit logs and notifications, and dispatches signed webhook deliveries. Send `Authorization: Bearer <CRON_SECRET>`. Supabase Cron can invoke this endpoint every minute using `supabase/background.sql`.
