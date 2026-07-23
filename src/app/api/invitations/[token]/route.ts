import { NextResponse } from "next/server";
import { getCurrentUser, hashToken } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const invitation = await db.organizationInvitation.findUnique({ where: { tokenHash: hashToken(token) }, include: { organization: { select: { name: true } }, invitedBy: { select: { name: true } } } }).catch(() => null);
  if (!invitation || invitation.acceptedAt || invitation.expiresAt <= new Date()) return NextResponse.json({ error: "Invitation is invalid or expired" }, { status: 404 });
  return NextResponse.json({ data: { email: invitation.email, invitedName: invitation.invitedName, role: invitation.role, projectRole: invitation.projectRole, organizationName: invitation.organization.name, invitedByName: invitation.invitedBy.name, expiresAt: invitation.expiresAt } });
}

export async function POST(_request: Request, context: { params: Promise<{ token: string }> }) {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({ error: "Sign in to accept this invitation" }, { status: 401 });
  const { token } = await context.params;
  const invitation = await db.organizationInvitation.findUnique({ where: { tokenHash: hashToken(token) }, include: { organization: true } }).catch(() => null);
  if (!invitation || invitation.acceptedAt || invitation.expiresAt <= new Date()) return NextResponse.json({ error: "Invitation is invalid or expired" }, { status: 404 });
  if (user.email.toLowerCase() !== invitation.email.toLowerCase()) return NextResponse.json({ error: `Sign in as ${invitation.email} to accept this invitation` }, { status: 403 });
  const projects = await db.project.findMany({ where: { organizationId: invitation.organizationId, id: { in: invitation.projectIds } }, select: { id: true } });
  await db.$transaction(async (tx) => {
    await tx.organizationMember.upsert({ where: { organizationId_userId: { organizationId: invitation.organizationId, userId: user.id } }, create: { organizationId: invitation.organizationId, userId: user.id, role: invitation.role }, update: {} });
    for (const project of projects) await tx.projectMember.upsert({ where: { projectId_userId: { projectId: project.id, userId: user.id } }, create: { projectId: project.id, userId: user.id, role: invitation.projectRole }, update: { role: invitation.projectRole } });
    await tx.organizationInvitation.update({ where: { id: invitation.id }, data: { acceptedAt: new Date() } });
  });
  return NextResponse.json({ data: { organizationId: invitation.organizationId, organizationName: invitation.organization.name } });
}
