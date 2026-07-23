import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { updateIssueSchema } from "@/lib/validation";
import { getCurrentUser } from "@/lib/auth";
import { issueForUser } from "@/lib/permissions";
import { unfinishedChildCount, validateIssueParent } from "@/lib/issue-hierarchy";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const authUser = await getCurrentUser();
  if (!authUser) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { id } = await context.params;
  if (!(await issueForUser(authUser.id, id))) return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  const issue = await db.issue.findUnique({
    where: { id },
    include: { status: true, assignee: true, reporter: true, parent: true, children: { include: { status: true } }, testCases: { orderBy: { createdAt: "asc" } }, activities: { orderBy: { createdAt: "desc" }, take: 25, include: { actor: true } } },
  });
  if (!issue) return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  return NextResponse.json({ data: issue });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const authUser = await getCurrentUser();
  if (!authUser) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { id } = await context.params;
  const input = updateIssueSchema.safeParse(await request.json());
  if (!input.success) return NextResponse.json({ error: "Invalid request", details: input.error.flatten() }, { status: 422 });
  const current = await issueForUser(authUser.id, id);
  if (!current) return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  const status = await db.projectStatus.findFirst({ where: { id: input.data.statusId, projectId: current.projectId } });
  if (!status) return NextResponse.json({ error: "Status does not belong to this project" }, { status: 422 });
  const parentError = await validateIssueParent({ projectId: current.projectId, issueId: id, type: input.data.type, parentId: input.data.parentId });
  if (parentError) return NextResponse.json({ error: parentError }, { status: 422 });
  if (status.category === "DONE") {
    const unfinished = await unfinishedChildCount(id);
    if (unfinished > 0) return NextResponse.json({ error: `Complete ${unfinished} child ${unfinished === 1 ? "issue" : "issues"} before moving this ${current.type.toLowerCase()} to Done.` }, { status: 422 });
  }
  const { version, dueDate, ...changes } = input.data;
  const dbChanges = { ...changes, description: changes.description ?? null, dueDate: dueDate ? new Date(`${dueDate}T23:59:59.999Z`) : null };
  const result = await db.$transaction(async (tx) => {
    const updated = await tx.issue.updateMany({ where: { id, version }, data: { ...dbChanges, version: { increment: 1 } } });
    if (!updated.count) return null;
    await tx.issueActivity.create({ data: { issueId: id, actorId: authUser.id, action: "issue.updated", metadata: { fields: Object.keys(dbChanges) } } });
    await tx.outboxEvent.create({ data: { topic: "issue.updated", aggregateId: id, payload: { issueId: id, projectId: current.projectId, actorId: authUser.id } } });
    return tx.issue.findUnique({ where: { id }, include: { status: true, assignee: true, parent: true, children: { include: { status: true } }, testCases: true } });
  });
  if (!result) return NextResponse.json({ error: "Issue was changed by someone else. Refresh and retry." }, { status: 409 });
  return NextResponse.json({ data: result });
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const authUser = await getCurrentUser();
  if (!authUser) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { id } = await context.params;
  if (!(await issueForUser(authUser.id, id))) return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  await db.issue.delete({ where: { id } });
  return new NextResponse(null, { status: 204 });
}
