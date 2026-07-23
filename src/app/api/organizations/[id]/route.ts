import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { organizationManagerForUser } from "@/lib/permissions";

const schema = z.object({ name: z.string().trim().min(2).max(80) });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { id } = await context.params; if (!(await organizationManagerForUser(user.id, id))) return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  const input = schema.safeParse(await request.json()); if (!input.success) return NextResponse.json({ error: "Enter a valid organization name" }, { status: 422 });
  return NextResponse.json({ data: await db.organization.update({ where: { id }, data: input.data }) });
}
