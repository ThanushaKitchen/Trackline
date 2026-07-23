# Delivery roadmap

## Milestone 1 — Foundation

- [x] Next.js and TypeScript application
- [x] PostgreSQL/Prisma model
- [x] Project and issue API foundations
- [x] Interactive board prototype
- [x] Architecture, product, API, and setup documentation
- [x] Repeatable demonstration database seed
- [x] Supabase connection and background-worker runbook
- [ ] Apply initial migration to the selected Supabase project

## Milestone 2 — Secure vertical slice

- [x] Password sign-in, secure database sessions, and development demo access
- [x] Protected pages and session-validated data APIs
- [x] Self-service registration and starter workspace provisioning
- [x] Email verification and password recovery lifecycle
- [x] Google and GitHub OAuth with verified-email account linking
- [x] Organization and project authorization policies
- [x] Persisted board queries and issue creation with demo fallback
- [x] Optimistic issue status transition endpoint
- [x] Issue detail and activity views
- [x] Jira-style issue create/edit dialog
- [x] Linked QA test cases and execution status
- [x] Unit test harness and validation tests

## Milestone 3 — Team workflow

- [x] Comments, assignees, and watchers
- [ ] Labels and custom fields
- [x] Optimistic concurrency
- [ ] Backlog ordering
- [ ] PostgreSQL full-text search and filters
- [x] Durable in-app notification and webhook worker
- [ ] Transactional email delivery provider
- [ ] Accessibility and responsive QA

## Milestone 4 — Production readiness

- [ ] Rate limits and security review
- [ ] Observability and audit exports
- [ ] CI/CD and preview environments
- [ ] Backup/restore and operations runbook
- [ ] Load tests and performance budgets
