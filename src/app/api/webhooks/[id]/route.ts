import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";

const schema = z.object({ active: z.boolean() });
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 }); const { id } = await context.params;
  const input = schema.safeParse(await request.json()); if (!input.success) return NextResponse.json({ error: "active is required" }, { status: 422 });
  const subscription = await db.webhookSubscription.findFirst({ where: { id, organization: { members: { some: { userId: user.id } } } } }); if (!subscription) return NextResponse.json({ error: "Webhook not found" }, { status: 404 });
  return NextResponse.json({ data: await db.webhookSubscription.update({ where: { id }, data: input.data }) });
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 }); const { id } = await context.params;
  const deleted = await db.webhookSubscription.deleteMany({ where: { id, organization: { members: { some: { userId: user.id } } } } });
  return deleted.count ? new NextResponse(null, { status: 204 }) : NextResponse.json({ error: "Webhook not found" }, { status: 404 });
}
