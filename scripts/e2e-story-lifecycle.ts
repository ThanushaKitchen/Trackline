import "dotenv/config";

const connectionString = process.env.LOCAL_DATABASE_URL || process.env.DATABASE_URL;
if (!connectionString) throw new Error("Set LOCAL_DATABASE_URL to the seeded localhost PostgreSQL database.");
const databaseUrl = new URL(connectionString);
if (!["localhost", "127.0.0.1", "::1"].includes(databaseUrl.hostname)) throw new Error("End-to-end lifecycle test refused: only localhost PostgreSQL is allowed.");
process.env.DATABASE_URL = connectionString;

async function main() {
  const { db } = await import("../src/lib/db");
  const { runBackgroundWorker } = await import("../src/lib/background-worker");
  try {
  const organization = await db.organization.findUnique({ where: { slug: "trackline-scale-lab" }, include: { members: { include: { user: true } }, projects: { where: { key: "PLAT" }, include: { statuses: { orderBy: { position: "asc" } } } } } });
  if (!organization) throw new Error("Run npm run db:seed:large-local first.");
  const project = organization.projects[0]; const owner = organization.members.find((member) => member.role === "OWNER")?.user; const assignee = organization.members.find((member) => member.user.email === "maya@trackline.local")?.user;
  if (!project || !owner || !assignee) throw new Error("The scale dataset is incomplete.");
  const statusByName = Object.fromEntries(project.statuses.map((status) => [status.name, status]));

  const story = await db.$transaction(async (tx) => {
    const sequence = await tx.project.update({ where: { id: project.id }, data: { issueSequence: { increment: 1 } }, select: { issueSequence: true } });
    const created = await tx.issue.create({ data: { projectId: project.id, number: sequence.issueSequence, title: "E2E: customer can complete workspace onboarding", description: "Verify the full story lifecycle from creation through completion.", type: "STORY", priority: "HIGH", statusId: statusByName.Backlog.id, reporterId: owner.id, assigneeId: assignee.id, points: 5, rank: `${Date.now()}` } });
    await tx.issueActivity.create({ data: { issueId: created.id, actorId: owner.id, action: "issue.created" } });
    await tx.outboxEvent.create({ data: { topic: "issue.created", aggregateId: created.id, payload: { issueId: created.id, projectId: project.id, organizationId: organization.id, actorId: owner.id } } });
    return created;
  });

  for (const name of ["To do", "In progress", "In review", "Done"]) {
    const status = statusByName[name];
    await db.$transaction(async (tx) => {
      await tx.issue.update({ where: { id: story.id }, data: { statusId: status.id, version: { increment: 1 } } });
      await tx.issueActivity.create({ data: { issueId: story.id, actorId: assignee.id, action: "issue.transitioned", metadata: { status: name } } });
      await tx.outboxEvent.create({ data: { topic: "issue.transitioned", aggregateId: story.id, payload: { issueId: story.id, projectId: project.id, organizationId: organization.id, statusId: status.id, actorId: assignee.id } } });
    });
  }

  const testCase = await db.testCase.create({ data: { issueId: story.id, creatorId: assignee.id, title: "Workspace onboarding completes", preconditions: "A new verified owner account exists", steps: ["Sign in", "Complete profile and organization", "Create project and team", "Launch Trackline"], expectedResult: "The project board opens and setup is logged", status: "PASSED" } });
  await db.outboxEvent.create({ data: { topic: "test-case.created", aggregateId: testCase.id, payload: { issueId: story.id, projectId: project.id, organizationId: organization.id, testCaseId: testCase.id, actorId: assignee.id } } });

  let processed = 0;
  do { const run = await runBackgroundWorker(50); processed += run.processed; if (run.scanned === 0) break; } while (processed < 500);

  const result = await db.issue.findUniqueOrThrow({ where: { id: story.id }, include: { status: true, assignee: true, activities: true, testCases: true, auditLogs: true } });
  const checks = { completed: result.status.name === "Done", assignedToMaya: result.assignee?.email === assignee.email, lifecycleEvents: result.activities.length, durableAuditEntries: result.auditLogs.length, testPassed: result.testCases.some((item) => item.status === "PASSED") };
  if (!checks.completed || !checks.assignedToMaya || checks.lifecycleEvents < 5 || checks.durableAuditEntries < 5 || !checks.testPassed) throw new Error(`Lifecycle verification failed: ${JSON.stringify(checks)}`);
    console.log(JSON.stringify({ issue: `${project.key}-${result.number}`, title: result.title, ...checks }, null, 2));
  } finally {
    await db.$disconnect();
  }
}

main();
