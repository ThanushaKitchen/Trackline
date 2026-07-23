import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { issueForUser } from "@/lib/permissions";

const schema = z.object({ body: z.string().trim().min(1).max(10_000) });

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { id } = await context.params; if (!(await issueForUser(user.id, id))) return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  const comments = await db.comment.findMany({ where: { issueId: id }, include: { author: { select: { id: true, name: true, avatarUrl: true } } }, orderBy: { createdAt: "asc" } });
  return NextResponse.json({ data: comments });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { id } = await context.params; const issue = await issueForUser(user.id, id); if (!issue) return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  const input = schema.safeParse(await request.json()); if (!input.success) return NextResponse.json({ error: "Comment cannot be empty" }, { status: 422 });
  const comment = await db.$transaction(async (tx) => {
    const created = await tx.comment.create({ data: { issueId: id, authorId: user.id, body: input.data.body }, include: { author: { select: { id: true, name: true, avatarUrl: true } } } });
    await tx.issueActivity.create({ data: { issueId: id, actorId: user.id, action: "comment.created", metadata: { commentId: created.id } } });
    await tx.outboxEvent.create({ data: { topic: "comment.created", aggregateId: id, payload: { issueId: id, projectId: issue.projectId, organizationId: issue.project.organizationId, commentId: created.id, actorId: user.id } } });
    await tx.issueWatcher.upsert({ where: { issueId_userId: { issueId: id, userId: user.id } }, update: {}, create: { issueId: id, userId: user.id } });
    return created;
  });
  return NextResponse.json({ data: comment }, { status: 201 });
}
