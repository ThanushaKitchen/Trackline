import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser, hashToken } from "@/lib/auth";
import { db } from "@/lib/db";
import { onboardingSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  const authUser = await getCurrentUser();
  if (!authUser) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (authUser.id === "demo-user") return NextResponse.json({ error: "Create a database account to use onboarding." }, { status: 409 });

  const membership = await db.organizationMember.findFirst({
    where: { userId: authUser.id, role: "OWNER" },
    include: { organization: { include: { projects: { orderBy: { createdAt: "asc" }, take: 1 } } } },
    orderBy: { organization: { createdAt: "asc" } },
  });
  const project = membership?.organization.projects[0];
  if (!membership || !project) return NextResponse.json({ error: "Your starter workspace is unavailable." }, { status: 409 });

  return NextResponse.json({ data: {
    completed: authUser.onboardingCompleted,
    profile: { name: authUser.name, email: authUser.email, jobTitle: authUser.jobTitle ?? "" },
    organization: { id: membership.organization.id, name: membership.organization.name, industry: membership.organization.industry ?? "", sizeBand: membership.organization.sizeBand ?? "2_10" },
    project: { id: project.id, name: project.name, key: project.key, description: project.description ?? "" },
  } });
}

export async function POST(request: Request) {
  const authUser = await getCurrentUser();
  if (!authUser) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (authUser.id === "demo-user") return NextResponse.json({ error: "Create a database account to save onboarding." }, { status: 409 });

  const input = onboardingSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Check the highlighted setup details.", details: input.error.flatten() }, { status: 422 });

  const membership = await db.organizationMember.findUnique({ where: { organizationId_userId: { organizationId: input.data.organizationId, userId: authUser.id } } });
  const project = await db.project.findFirst({ where: { id: input.data.projectId, organizationId: input.data.organizationId }, select: { id: true } });
  if (!membership || membership.role !== "OWNER" || !project) return NextResponse.json({ error: "Only the workspace owner can finish this setup." }, { status: 403 });

  const teammates = [...new Map(input.data.teammates.filter((item) => item.email !== authUser.email.toLowerCase()).map((item) => [item.email, item])).values()];
  const invitationResults: Array<{ email: string; inviteUrl: string }> = [];
  const origin = new URL(request.url).origin;

  try {
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: authUser.id }, data: { name: input.data.profile.name, jobTitle: input.data.profile.jobTitle, onboardingCompletedAt: new Date() } });
      await tx.organization.update({ where: { id: input.data.organizationId }, data: { name: input.data.organization.name, industry: input.data.organization.industry, sizeBand: input.data.organization.sizeBand } });
      await tx.project.update({ where: { id: input.data.projectId }, data: { name: input.data.project.name, key: input.data.project.key, description: input.data.project.description } });
      await tx.projectMember.upsert({ where: { projectId_userId: { projectId: input.data.projectId, userId: authUser.id } }, create: { projectId: input.data.projectId, userId: authUser.id, role: "LEAD" }, update: { role: "LEAD" } });

      for (const teammate of teammates) {
        const existing = await tx.user.findUnique({ where: { email: teammate.email }, select: { id: true } });
        if (existing) {
          const currentMembership = await tx.organizationMember.findUnique({ where: { organizationId_userId: { organizationId: input.data.organizationId, userId: existing.id } } });
          await tx.organizationMember.upsert({
            where: { organizationId_userId: { organizationId: input.data.organizationId, userId: existing.id } },
            create: { organizationId: input.data.organizationId, userId: existing.id, role: teammate.organizationRole },
            update: currentMembership?.role === "OWNER" ? {} : { role: teammate.organizationRole },
          });
          await tx.projectMember.upsert({ where: { projectId_userId: { projectId: input.data.projectId, userId: existing.id } }, create: { projectId: input.data.projectId, userId: existing.id, role: teammate.projectRole }, update: { role: teammate.projectRole } });
          await tx.organizationInvitation.deleteMany({ where: { organizationId: input.data.organizationId, email: teammate.email } });
          continue;
        }

        const rawToken = randomBytes(32).toString("base64url");
        await tx.organizationInvitation.upsert({
          where: { organizationId_email: { organizationId: input.data.organizationId, email: teammate.email } },
          create: { organizationId: input.data.organizationId, email: teammate.email, invitedName: teammate.name, role: teammate.organizationRole, projectIds: [input.data.projectId], projectRole: teammate.projectRole, tokenHash: hashToken(rawToken), invitedById: authUser.id, expiresAt: new Date(Date.now() + 7 * 86_400_000) },
          update: { invitedName: teammate.name, role: teammate.organizationRole, projectIds: [input.data.projectId], projectRole: teammate.projectRole, tokenHash: hashToken(rawToken), invitedById: authUser.id, expiresAt: new Date(Date.now() + 7 * 86_400_000), acceptedAt: null },
        });
        invitationResults.push({ email: teammate.email, inviteUrl: `${origin}/invite?token=${encodeURIComponent(rawToken)}` });
      }
    });
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && error.code === "P2002") return NextResponse.json({ error: "That project key is already used in this organization." }, { status: 409 });
    return NextResponse.json({ error: "Trackline could not save the workspace setup. Please try again." }, { status: 500 });
  }

  return NextResponse.json({ data: { completed: true, projectId: input.data.projectId, invitations: invitationResults } });
}
