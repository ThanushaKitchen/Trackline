import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { issueForUser } from "@/lib/permissions";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { id } = await context.params; if (!(await issueForUser(user.id, id))) return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  const watcher = await db.issueWatcher.findUnique({ where: { issueId_userId: { issueId: id, userId: user.id } } });
  return NextResponse.json({ watching: Boolean(watcher) });
}

export async function PUT(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { id } = await context.params; if (!(await issueForUser(user.id, id))) return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  await db.issueWatcher.upsert({ where: { issueId_userId: { issueId: id, userId: user.id } }, update: {}, create: { issueId: id, userId: user.id } });
  return NextResponse.json({ watching: true });
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { id } = await context.params;
  await db.issueWatcher.deleteMany({ where: { issueId: id, userId: user.id } });
  return NextResponse.json({ watching: false });
}
