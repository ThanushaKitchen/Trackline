import "dotenv/config";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/security/password";

const connectionString = process.env.LOCAL_DATABASE_URL || process.env.DATABASE_URL;
if (!connectionString) throw new Error("Set LOCAL_DATABASE_URL to a localhost PostgreSQL database.");
const databaseUrl = new URL(connectionString);
if (!["localhost", "127.0.0.1", "::1"].includes(databaseUrl.hostname)) throw new Error("Large seed refused: this command only runs against localhost PostgreSQL.");

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 10 }) });
const organizationSlug = "trackline-scale-lab";
const issueCountPerProject = 80;

async function main() {
  const existing = await db.organization.findUnique({ where: { slug: organizationSlug } });
  if (existing) throw new Error(`Local scale dataset already exists (${existing.id}). Use a fresh local database to rerun it.`);

  const passwordHash = await hashPassword("TracklineLocal123!");
  const people = [
    ["owner@trackline.local", "Alex Morgan", "Engineering Director"],
    ["maya@trackline.local", "Maya Chen", "Product Manager"],
    ["liam@trackline.local", "Liam Hart", "Frontend Engineer"],
    ["nora@trackline.local", "Nora Reed", "Backend Engineer"],
    ["owen@trackline.local", "Owen Diaz", "QA Lead"],
    ["priya@trackline.local", "Priya Shah", "UX Designer"],
    ["sam@trackline.local", "Sam Wilson", "Data Engineer"],
    ["ines@trackline.local", "Ines Costa", "Mobile Engineer"],
    ["kai@trackline.local", "Kai Brooks", "DevOps Engineer"],
    ["zoe@trackline.local", "Zoe Martin", "QA Engineer"],
    ["amir@trackline.local", "Amir Khan", "Security Engineer"],
    ["emma@trackline.local", "Emma Stone", "Technical Writer"],
  ] as const;
  await db.user.createMany({ data: people.map(([email, name, jobTitle]) => ({ id: randomUUID(), email, name, jobTitle, passwordHash, emailVerifiedAt: new Date(), onboardingCompletedAt: new Date() })) });
  const users = await db.user.findMany({ where: { email: { in: people.map(([email]) => email) } }, orderBy: { email: "asc" } });
  const owner = users.find((user) => user.email === "owner@trackline.local");
  if (!owner) throw new Error("Local owner was not created.");

  const organization = await db.organization.create({ data: { name: "Trackline Scale Lab", slug: organizationSlug, industry: "Software", sizeBand: "11_50" } });
  await db.organizationMember.createMany({ data: users.map((user) => ({ organizationId: organization.id, userId: user.id, role: user.id === owner.id ? "OWNER" as const : "MEMBER" as const })) });

  const projects = [
    ["Platform Reliability", "PLAT", "Infrastructure, authentication, and platform foundations"],
    ["Customer Web", "WEB", "Customer-facing web experiences and conversion"],
    ["Mobile Apps", "MOB", "iOS and Android product delivery"],
    ["Data Intelligence", "DATA", "Analytics, reporting, and machine learning workflows"],
    ["Operations", "OPS", "Internal tooling and operational excellence"],
  ] as const;

  let totalIssues = 0;
  for (const [name, key, description] of projects) {
    const project = await db.project.create({ data: {
      organizationId: organization.id, name, key, description, issueSequence: issueCountPerProject,
      statuses: { create: [
        { name: "Backlog", category: "BACKLOG", position: 0 },
        { name: "To do", category: "TODO", position: 1 },
        { name: "In progress", category: "IN_PROGRESS", position: 2 },
        { name: "In review", category: "IN_PROGRESS", position: 3 },
        { name: "Done", category: "DONE", position: 4 },
      ] },
    }, include: { statuses: { orderBy: { position: "asc" } } } });
    await db.projectMember.createMany({ data: users.map((user) => ({ projectId: project.id, userId: user.id, role: user.id === owner.id ? "LEAD" as const : "MEMBER" as const })) });
    const sprint = await db.sprint.create({ data: { projectId: project.id, name: `${key} Delivery Sprint`, goal: `Move ${name} priorities to production`, startsAt: new Date("2026-07-20T00:00:00Z"), endsAt: new Date("2026-08-02T23:59:59Z"), isActive: true } });

    const types = ["EPIC", "STORY", "TASK", "BUG"] as const;
    const priorities = ["MEDIUM", "HIGH", "LOW", "URGENT"] as const;
    const issueRows = Array.from({ length: issueCountPerProject }, (_, index) => {
      const number = index + 1; const status = project.statuses[index % project.statuses.length]; const assignee = users[index % users.length];
      return { id: randomUUID(), projectId: project.id, number, title: `${name} ${types[index % types.length].toLowerCase()} ${number}`, description: `Scale-test work item ${number} for ${name}. Includes acceptance criteria, ownership, and delivery tracking.`, type: types[index % types.length], priority: priorities[index % priorities.length], statusId: status.id, reporterId: owner.id, assigneeId: assignee.id, sprintId: sprint.id, parentId: null as string | null, dueDate: new Date(Date.UTC(2026, 6, 25 + index % 24, 23, 59, 59)), points: [1, 2, 3, 5, 8][index % 5], rank: String(number).padStart(6, "0"), version: 1 };
    });
    for (let index = 0; index < issueRows.length; index += 1) {
      if (index % 4 !== 0) issueRows[index].parentId = issueRows[index - 1].id;
    }
    await db.issue.createMany({ data: issueRows });
    await db.issueActivity.createMany({ data: issueRows.map((issue) => ({ id: randomUUID(), issueId: issue.id, actorId: owner.id, action: "issue.created", metadata: { seeded: true } })) });
    await db.auditLog.createMany({ data: issueRows.map((issue) => ({ id: randomUUID(), organizationId: organization.id, projectId: project.id, issueId: issue.id, actorId: owner.id, sourceEventId: `seed-${issue.id}`, action: "issue.created", entityType: "Issue", entityId: issue.id, metadata: { seeded: true } })) });
    await db.testCase.createMany({ data: issueRows.filter((_, index) => index % 10 === 0).map((issue) => ({ id: randomUUID(), issueId: issue.id, creatorId: owner.id, title: `Verify ${issue.title}`, preconditions: "Local scale dataset is available", steps: ["Open the issue", "Perform the expected behavior", "Record the result"], expectedResult: "The acceptance criteria are satisfied", status: issue.number % 20 === 1 ? "PASSED" as const : "READY" as const })) });
    totalIssues += issueRows.length;
  }

  console.log(JSON.stringify({ database: databaseUrl.pathname.slice(1), organization: organization.name, users: users.length, projects: projects.length, issues: totalIssues, login: "owner@trackline.local / TracklineLocal123!" }, null, 2));
}

main().finally(() => db.$disconnect());
