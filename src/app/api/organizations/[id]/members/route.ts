import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, hashToken } from "@/lib/auth";
import { db } from "@/lib/db";
import { organizationManagerForUser } from "@/lib/permissions";

const schema = z.object({
  emails: z.array(z.string().trim().email().transform((value) => value.toLowerCase())).min(1).max(50),
  role: z.enum(["ADMIN", "MEMBER"]).default("MEMBER"),
  projectIds: z.array(z.string()).max(50).default([]),
});

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { id } = await context.params; if (!(await organizationManagerForUser(user.id, id))) return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  const [members, invitations] = await Promise.all([
    db.organizationMember.findMany({ where: { organizationId: id }, include: { user: { select: { id: true, name: true, email: true, avatarUrl: true } } }, orderBy: { user: { name: "asc" } } }),
    db.organizationInvitation.findMany({ where: { organizationId: id, acceptedAt: null, expiresAt: { gt: new Date() } }, select: { id: true, email: true, invitedName: true, role: true, projectRole: true, projectIds: true, expiresAt: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
  ]);
  return NextResponse.json({ data: { members, invitations } });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { id } = await context.params; if (!(await organizationManagerForUser(user.id, id))) return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  const input = schema.safeParse(await request.json()); if (!input.success) return NextResponse.json({ error: "Enter one or more valid email addresses", details: input.error.flatten() }, { status: 422 });
  const validProjects = await db.project.findMany({ where: { organizationId: id, id: { in: input.data.projectIds } }, select: { id: true } });
  if (validProjects.length !== new Set(input.data.projectIds).size) return NextResponse.json({ error: "A selected project does not belong to this organization" }, { status: 422 });
  const origin = new URL(request.url).origin; const results = [];
  for (const email of [...new Set(input.data.emails)]) {
    const existing = await db.user.findUnique({ where: { email } });
    if (existing) {
      await db.$transaction(async (tx) => {
        const membership = await tx.organizationMember.findUnique({ where: { organizationId_userId: { organizationId: id, userId: existing.id } } });
        await tx.organizationMember.upsert({ where: { organizationId_userId: { organizationId: id, userId: existing.id } }, create: { organizationId: id, userId: existing.id, role: input.data.role }, update: membership?.role === "OWNER" ? {} : { role: input.data.role } });
        for (const project of validProjects) await tx.projectMember.upsert({ where: { projectId_userId: { projectId: project.id, userId: existing.id } }, create: { projectId: project.id, userId: existing.id, role: "MEMBER" }, update: {} });
        await tx.organizationInvitation.deleteMany({ where: { organizationId: id, email } });
      });
      results.push({ email, status: "added" }); continue;
    }
    const rawToken = randomBytes(32).toString("base64url");
    await db.organizationInvitation.upsert({ where: { organizationId_email: { organizationId: id, email } }, create: { organizationId: id, email, role: input.data.role, projectIds: validProjects.map((item) => item.id), projectRole: "MEMBER", tokenHash: hashToken(rawToken), invitedById: user.id, expiresAt: new Date(Date.now() + 7 * 86_400_000) }, update: { role: input.data.role, projectIds: validProjects.map((item) => item.id), projectRole: "MEMBER", tokenHash: hashToken(rawToken), invitedById: user.id, expiresAt: new Date(Date.now() + 7 * 86_400_000), acceptedAt: null } });
    results.push({ email, status: "invited", inviteUrl: `${origin}/invite?token=${encodeURIComponent(rawToken)}` });
  }
  return NextResponse.json({ data: results }, { status: 201 });
}
