import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createIssueSchema } from "@/lib/validation";
import { getCurrentUser } from "@/lib/auth";
import { projectForUser } from "@/lib/permissions";
import { validateIssueParent } from "@/lib/issue-hierarchy";

export async function GET(request: Request) {
  const authUser = await getCurrentUser();
  if (!authUser) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const projectId = new URL(request.url).searchParams.get("projectId");
  if (!projectId) return NextResponse.json({ error: "projectId is required" }, { status: 400 });
  if (!(await projectForUser(authUser.id, projectId))) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const issues = await db.issue.findMany({
    where: { projectId }, include: { status: true, parent: { select: { id: true, number: true, title: true, type: true } }, children: { select: { id: true, number: true, title: true, type: true, status: { select: { category: true } } } }, assignee: { select: { id: true, name: true, avatarUrl: true } } },
    orderBy: [{ status: { position: "asc" } }, { rank: "asc" }],
  });
  return NextResponse.json({ data: issues });
}

export async function POST(request: Request) {
  const authUser = await getCurrentUser();
  if (!authUser) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const input = createIssueSchema.safeParse(await request.json());
  if (!input.success) return NextResponse.json({ error: "Invalid request", details: input.error.flatten() }, { status: 422 });
  if (!(await projectForUser(authUser.id, input.data.projectId))) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const parentError = await validateIssueParent({ projectId: input.data.projectId, type: input.data.type, parentId: input.data.parentId });
  if (parentError) return NextResponse.json({ error: parentError }, { status: 422 });
  const issue = await db.$transaction(async (tx) => {
    const project = await tx.project.update({ where: { id: input.data.projectId }, data: { issueSequence: { increment: 1 } }, include: { statuses: { orderBy: { position: "asc" }, take: 1 } } });
    const status = input.data.statusId
      ? await tx.projectStatus.findFirst({ where: { id: input.data.statusId, projectId: project.id } })
      : project.statuses[0];
    if (!status) throw new Error("Project has no statuses");
    const { dueDate, ...validatedIssue } = input.data;
    const issueData = { ...validatedIssue, dueDate: dueDate ? new Date(`${dueDate}T23:59:59.999Z`) : null, reporterId: authUser.id };
    delete issueData.statusId;
    const created = await tx.issue.create({ data: { ...issueData, number: project.issueSequence, statusId: status.id, rank: `${Date.now()}` } });
    await tx.issueActivity.create({ data: { issueId: created.id, actorId: authUser.id, action: "issue.created" } });
    await tx.outboxEvent.create({ data: { topic: "issue.created", aggregateId: created.id, payload: { issueId: created.id, projectId: created.projectId, organizationId: project.organizationId, actorId: authUser.id } } });
    return created;
  });
  return NextResponse.json({ data: issue }, { status: 201 });
}
