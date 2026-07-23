# Trackline product definition

## Product promise

Trackline helps product and engineering teams see what matters, decide what is next, and keep work moving without heavyweight administration.

## MVP

1. User authentication and workspace membership.
2. Projects with stable keys and member roles.
3. Issues with type, priority, status, assignee, comments, and activity.
4. Kanban board with ordering and transitions.
5. Search and basic filters.
6. Audit-safe issue history.

## Implemented vertical slice

A signed-in user can create and immediately select a project, create a Story, Task, Bug, or Epic, assign it, move it through Backlog, To do, In progress, In review, and Done, link executable test cases, and inspect durable activity history. Project selection survives a refresh.

The left navigation is functional rather than decorative: Workspace opens the board, Search filters issues, Roadmap opens the timeline, Projects switches projects, My work shows the signed-in user's assignments, Team workload groups assignments by teammate, Activity log opens audit history, Navigation guide explains every control, and Workspace settings manages organizations, projects, and members.

## Work hierarchy and completion

Trackline uses `Epic → Story → Task → Bug`. A Story can be assigned to an Epic, a Task to a Story, and a Bug to a Task. The `x/y children done` value is derived from direct child workflow states, so completing one Task changes its Story from (for example) `2/5` to `3/5`; it does not rewrite the Story's original point estimate. A parent cannot move to Done while any direct child remains open.

Every issue can have a deadline. Board cards show due or overdue dates, employee dashboards surface overdue work, and the timeline uses creation-to-deadline duration for scheduled bars. Issues without a deadline retain a clearly marked points-based duration estimate.

## First-login experience

New owners enter a four-step setup assistant after their first successful sign-in:

1. Confirm their name and job title.
2. Name the company, choose its industry, and record its size.
3. Configure the first project, Jira-style key, and purpose.
4. Add teammates with organization access and project-specific roles.

The assistant reshapes the starter workspace instead of creating duplicates. Existing Trackline accounts join immediately; other teammates receive invitation links. Existing workspaces created before this feature are marked complete during migration and are not interrupted.

## Not in the first release

Custom workflows, arbitrary custom fields, Scrum reports, automation rules, external integrations, and enterprise SSO remain later milestones.
