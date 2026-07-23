import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";

const createSchema = z.object({ name: z.string().trim().min(2).max(80) });

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const memberships = await db.organizationMember.findMany({
    where: { userId: user.id },
    include: { organization: { include: {
      projects: { orderBy: { createdAt: "asc" } },
      members: { include: { user: { select: { id: true, name: true, email: true, avatarUrl: true } } }, orderBy: { user: { name: "asc" } } },
      invitations: { where: { acceptedAt: null, expiresAt: { gt: new Date() } }, select: { id: true, email: true, invitedName: true, role: true, projectRole: true, projectIds: true, expiresAt: true, createdAt: true }, orderBy: { createdAt: "desc" } },
    } } },
    orderBy: { organization: { createdAt: "asc" } },
  });
  return NextResponse.json({ data: memberships.map(({ role, organization }) => ({ ...organization, currentUserRole: role })) });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const input = createSchema.safeParse(await request.json());
  if (!input.success) return NextResponse.json({ error: "Enter an organization name" }, { status: 422 });
  const base = input.data.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 48) || "workspace";
  const organization = await db.organization.create({ data: { name: input.data.name, slug: `${base}-${randomBytes(3).toString("hex")}`, members: { create: { userId: user.id, role: "OWNER" } } } });
  return NextResponse.json({ data: organization }, { status: 201 });
}
