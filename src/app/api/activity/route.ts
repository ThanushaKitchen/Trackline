import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { issueForUser, projectForUser } from "@/lib/permissions";

export async function GET(request: Request) {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const params = new URL(request.url).searchParams; const issueId = params.get("issueId"); const projectId = params.get("projectId");
  if (issueId && !(await issueForUser(user.id, issueId))) return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  if (projectId && !(await projectForUser(user.id, projectId))) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const activity = await db.auditLog.findMany({ where: { ...(issueId ? { issueId } : {}), ...(projectId ? { projectId } : {}), organization: { members: { some: { userId: user.id } } } }, include: { actor: { select: { id: true, name: true, avatarUrl: true } }, issue: { select: { id: true, number: true, title: true, project: { select: { key: true } } } } }, orderBy: { createdAt: "desc" }, take: 100 });
  return NextResponse.json({ data: activity });
}
