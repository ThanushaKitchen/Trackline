import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/security/password";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required");
if (!connectionString.startsWith("postgresql://") && !connectionString.startsWith("postgres://")) {
  throw new Error("DATABASE_URL must be a Supabase PostgreSQL connection string beginning with postgresql:// or postgres://. Copy the Session pooler URL from Supabase Dashboard → Connect.");
}
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

async function main() {
  await db.session.deleteMany();
  await db.oAuthAccount.deleteMany();
  await db.emailVerificationToken.deleteMany();
  await db.passwordResetToken.deleteMany();
  await db.organizationInvitation.deleteMany();
  await db.webhookDelivery.deleteMany();
  await db.webhookSubscription.deleteMany();
  await db.notification.deleteMany();
  await db.auditLog.deleteMany();
  await db.backgroundJobRun.deleteMany();
  await db.outboxEvent.deleteMany();
  await db.issueActivity.deleteMany();
  await db.testCase.deleteMany();
  await db.comment.deleteMany();
  await db.issueWatcher.deleteMany();
  await db.issue.deleteMany();
  await db.sprint.deleteMany();
  await db.projectStatus.deleteMany();
  await db.projectMember.deleteMany();
  await db.project.deleteMany();
  await db.organizationMember.deleteMany();
  await db.organization.deleteMany();
  await db.user.deleteMany();

  const demoPasswordHash = await hashPassword("TracklineDemo123!");
  const users = await Promise.all([
    ["maya@trackline.demo", "Maya Chen"],
    ["liam@trackline.demo", "Liam Hart"],
    ["nora@trackline.demo", "Nora Reed"],
    ["owen@trackline.demo", "Owen Diaz"],
    ["demo@trackline.dev", "Dheeraj K"],
  ].map(([email, name]) => db.user.create({ data: { email, name, jobTitle: email === "demo@trackline.dev" ? "Project owner" : "Team member", passwordHash: email === "demo@trackline.dev" ? demoPasswordHash : null, emailVerifiedAt: new Date(), onboardingCompletedAt: new Date() } })));

  const organization = await db.organization.create({ data: {
    name: "Acme Studio", slug: "acme-studio", industry: "Software", sizeBand: "2_10",
    members: { create: users.map((user, index) => ({ userId: user.id, role: index === 4 ? "OWNER" : "MEMBER" })) },
  } });

  const project = await db.project.create({ data: {
    organizationId: organization.id, name: "Trackline", key: "TL",
    description: "Plan, prioritize, and ship the next version of Trackline.", issueSequence: 27,
    members: { create: users.map((user, index) => ({ userId: user.id, role: index === 4 ? "LEAD" : "MEMBER" })) },
    statuses: { create: [
      { name: "Backlog", category: "BACKLOG", position: 0 },
      { name: "In progress", category: "IN_PROGRESS", position: 1 },
      { name: "In review", category: "IN_PROGRESS", position: 2 },
      { name: "Done", category: "DONE", position: 3 },
    ] },
  }, include: { statuses: true } });

  const sprint = await db.sprint.create({ data: {
    projectId: project.id, name: "Checkout foundations", goal: "Make checkout reliable and ready for launch",
    startsAt: new Date("2026-07-15T00:00:00Z"), endsAt: new Date("2026-07-28T23:59:59Z"), isActive: true,
  } });
  const status = Object.fromEntries(project.statuses.map((item) => [item.name, item.id]));
  const issues = [
    [18, "Add email receipt after checkout", "Send a branded receipt after a successful payment.", "Backlog", 3, 0],
    [21, "Improve empty states", "Guide new users when boards and filters have no results.", "Backlog", 2, 1],
    [24, "Build PayPal checkout flow", "Create and capture PayPal orders from the checkout page.", "In progress", 8, 2],
    [25, "Fix discount calculation", "Percentage discounts are applied twice when a coupon is edited.", "In progress", 5, 3],
    [27, "Add loading state to payment button", "Prevent duplicate submissions while payment is processing.", "In review", 2, 0],
    [12, "Create customer profile page", "Customers can view their profile and recent orders.", "Done", 5, 1],
    [14, "Set up payment database tables", "Persist providers, transactions and refund records.", "Done", 3, 2],
  ] as const;
  for (const [number, title, description, statusName, points, assignee] of issues) {
    const createdIssue = await db.issue.create({ data: {
      projectId: project.id, number, title, description, statusId: status[statusName], points,
      sprintId: sprint.id, reporterId: users[4].id, assigneeId: users[assignee].id,
      type: number === 25 ? "BUG" : "STORY", priority: number === 25 ? "HIGH" : "MEDIUM", rank: String(number).padStart(4, "0"),
    } });
    await db.issueWatcher.create({ data: { issueId: createdIssue.id, userId: users[4].id } });
    await db.issueActivity.create({ data: { issueId: createdIssue.id, actorId: users[assignee].id, action: "issue.created" } });
    await db.outboxEvent.create({ data: { topic: "issue.created", aggregateId: createdIssue.id, payload: { issueId: createdIssue.id, projectId: project.id, organizationId: organization.id, actorId: users[assignee].id } } });
    if ([24, 25, 12].includes(number)) {
      await db.testCase.create({ data: {
        issueId: createdIssue.id,
        creatorId: users[4].id,
        title: number === 24 ? "Complete a PayPal payment" : number === 25 ? "Edited coupon applies once" : "Customer views order history",
        preconditions: number === 24 ? "Buyer has a valid PayPal sandbox account" : number === 25 ? "A 10% coupon exists" : "Customer has previous orders",
        steps: number === 24 ? ["Open checkout", "Choose PayPal", "Approve the payment"] : number === 25 ? ["Apply coupon", "Edit cart quantity", "Recalculate total"] : ["Sign in", "Open profile", "Open order history"],
        expectedResult: number === 24 ? "Order is created and confirmation is displayed" : number === 25 ? "The discount remains exactly 10%" : "Orders appear newest first",
        status: number === 25 ? "FAILED" : number === 12 ? "PASSED" : "READY",
      } });
    }
  }
  console.log(`Seeded ${organization.name} / ${project.name} with ${issues.length} issues.`);
}

main().finally(() => db.$disconnect());
