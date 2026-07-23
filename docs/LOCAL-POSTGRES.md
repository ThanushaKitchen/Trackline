# Run Trackline with local PostgreSQL

Use this setup to test the complete product locally without Supabase or Redis. The large-data commands deliberately refuse to run unless the database host is `localhost`, `127.0.0.1`, or `::1`.

## What this creates

```mermaid
flowchart LR
  Login["Local login"] --> Org["Trackline Scale Lab"]
  Org --> Projects["5 projects"]
  Projects --> Issues["400 issues"]
  Issues --> Types["Stories, tasks, bugs, epics"]
  Issues --> Workflow["Backlog → To do → In progress → In review → Done"]
  Issues --> QA["Linked test cases"]
  Issues --> History["Activity and durable audit logs"]
  Org --> Team["12 team members with assignments"]
```

## 1. Create an empty database

Use your normal PostgreSQL administrator account. Replace the password and port in the connection string if yours differ.

```bash
createdb trackline_local
export LOCAL_DATABASE_URL="postgresql://postgres:your_password@localhost:5432/trackline_local"
```

If `createdb` is unavailable, create `trackline_local` with pgAdmin or another PostgreSQL client.

## 2. Apply the schema and load scale data

From the Trackline project directory:

```bash
npm install
DATABASE_URL="$LOCAL_DATABASE_URL" npm run db:deploy
DATABASE_URL="$LOCAL_DATABASE_URL" npm run db:seed:large-local
```

The scale seed is additive and guarded. It will stop rather than overwrite an existing `Trackline Scale Lab` organization.

## 3. Prove the full Story lifecycle

```bash
DATABASE_URL="$LOCAL_DATABASE_URL" npm run test:e2e:local
```

The verification creates a real Story, assigns it to a teammate, transitions it through every workflow state to Done, adds a passed test case, processes background events, and checks the resulting activity and audit records.

## 4. Start Trackline

```bash
DATABASE_URL="$LOCAL_DATABASE_URL" \
DATABASE_URL_SERVERLESS="$LOCAL_DATABASE_URL" \
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in with:

- Email: `owner@trackline.local`
- Password: `TracklineLocal123!`

## 5. Test the working screens

```mermaid
flowchart TD
  SignIn["Sign in"] --> Projects["Projects: select or create a project"]
  Projects --> Create["Create issue: choose Story, Task, Bug, or Epic"]
  Create --> Hierarchy["Choose parent: Epic → Story → Task → Bug"]
  Hierarchy --> Deadline["Set deadline; timeline shows scheduled duration"]
  Deadline --> Complete["Finish children before parent can move to Done"]
  Create --> Assign["Choose status, priority, points, and assignee"]
  Assign --> Move["Move or edit through workflow states"]
  Move --> Test["Add test case and record result"]
  Test --> Activity["Activity log: confirm every team action"]
  Projects --> Work["My work: signed-in user's tasks"]
  Projects --> Team["Team workload: assignments for every member"]
```

Run the worker after creating or editing issues if you want pending background events to appear immediately in the durable activity feed:

```bash
DATABASE_URL="$LOCAL_DATABASE_URL" npm run jobs:run
```

In production this command is normally invoked on a schedule; Redis is not required because Trackline uses PostgreSQL's transactional outbox.

## Common connection problems

- `P1000 Authentication failed`: the PostgreSQL username/password in `LOCAL_DATABASE_URL` is wrong.
- `ETIMEDOUT`: PostgreSQL is not reachable at that host/port, or a hosted pooler is blocked.
- `zsh: command not found: prisma`: use the package script (`npm run db:deploy`) or `npx prisma`; Prisma is installed locally, not globally.
- The UI says demo fallback: inspect `/api/health`, confirm the server was started with the local `DATABASE_URL`, then restart `npm run dev`.
