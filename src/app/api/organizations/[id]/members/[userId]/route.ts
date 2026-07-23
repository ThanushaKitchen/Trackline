import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { organizationManagerForUser } from "@/lib/permissions";

const schema = z.object({ role: z.enum(["OWNER", "ADMIN", "MEMBER"]) });

export async function PATCH(request: Request, context: { params: Promise<{ id: string; userId: string }> }) {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { id, userId } = await context.params; const manager = await organizationManagerForUser(user.id, id); if (!manager) return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  const input = schema.safeParse(await request.json()); if (!input.success) return NextResponse.json({ error: "Invalid role" }, { status: 422 });
  const target = await db.organizationMember.findUnique({ where: { organizationId_userId: { organizationId: id, userId } } }); if (!target) return NextResponse.json({ error: "Member not found" }, { status: 404 });
  if ((target.role === "OWNER" || input.data.role === "OWNER") && manager.role !== "OWNER") return NextResponse.json({ error: "Only an owner can change owner access" }, { status: 403 });
  if (target.role === "OWNER" && input.data.role !== "OWNER" && await db.organizationMember.count({ where: { organizationId: id, role: "OWNER" } }) <= 1) return NextResponse.json({ error: "An organization must keep at least one owner" }, { status: 409 });
  return NextResponse.json({ data: await db.organizationMember.update({ where: { organizationId_userId: { organizationId: id, userId } }, data: input.data }) });
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string; userId: string }> }) {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { id, userId } = await context.params; const manager = await organizationManagerForUser(user.id, id); if (!manager) return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  const target = await db.organizationMember.findUnique({ where: { organizationId_userId: { organizationId: id, userId } } }); if (!target) return NextResponse.json({ error: "Member not found" }, { status: 404 });
  if (target.role === "OWNER" && (manager.role !== "OWNER" || await db.organizationMember.count({ where: { organizationId: id, role: "OWNER" } }) <= 1)) return NextResponse.json({ error: "The last owner cannot be removed" }, { status: 409 });
  await db.$transaction([db.projectMember.deleteMany({ where: { userId, project: { organizationId: id } } }), db.organizationMember.delete({ where: { organizationId_userId: { organizationId: id, userId } } })]);
  return new NextResponse(null, { status: 204 });
}
