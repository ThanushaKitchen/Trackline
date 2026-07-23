import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { issueForUser } from "@/lib/permissions";
import { unfinishedChildCount } from "@/lib/issue-hierarchy";

const inputSchema = z.object({ statusId: z.string().min(1), version: z.number().int().positive() });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const authUser = await getCurrentUser();
  if (!authUser) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { id } = await context.params;
  const input = inputSchema.safeParse(await request.json());
  if (!input.success) return NextResponse.json({ error: "Invalid request", details: input.error.flatten() }, { status: 422 });
  const issue = await issueForUser(authUser.id, id);
  if (!issue) return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  const status = await db.projectStatus.findFirst({ where: { id: input.data.statusId, projectId: issue.projectId } });
  if (!status) return NextResponse.json({ error: "Status does not belong to this project" }, { status: 422 });
  if (status.category === "DONE") {
    const unfinished = await unfinishedChildCount(id);
    if (unfinished > 0) return NextResponse.json({ error: `Complete ${unfinished} child ${unfinished === 1 ? "issue" : "issues"} before moving this ${issue.type.toLowerCase()} to Done.` }, { status: 422 });
  }
  const result = await db.$transaction(async (tx) => {
    const updated = await tx.issue.updateMany({ where: { id, version: input.data.version }, data: { statusId: input.data.statusId, version: { increment: 1 } } });
    if (updated.count === 0) return null;
    await tx.issueActivity.create({ data: { issueId: id, actorId: authUser.id, action: "issue.transitioned", metadata: { statusId: input.data.statusId } } });
    await tx.outboxEvent.create({ data: { topic: "issue.transitioned", aggregateId: id, payload: { issueId: id, statusId: input.data.statusId, actorId: authUser.id } } });
    return tx.issue.findUnique({ where: { id }, include: { status: true } });
  });
  if (!result) return NextResponse.json({ error: "Issue changed; refresh and retry" }, { status: 409 });
  return NextResponse.json({ data: result });
}
