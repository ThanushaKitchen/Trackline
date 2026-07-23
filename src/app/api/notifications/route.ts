import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET() {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const data = await db.notification.findMany({ where: { userId: user.id }, include: { issue: { select: { id: true, number: true, title: true, project: { select: { key: true } } } } }, orderBy: { createdAt: "desc" }, take: 100 });
  return NextResponse.json({ data, unread: data.filter((item) => !item.readAt).length });
}

const schema = z.object({ id: z.string().optional(), all: z.boolean().optional() }).refine((value) => value.id || value.all);
export async function PATCH(request: Request) {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const input = schema.safeParse(await request.json()); if (!input.success) return NextResponse.json({ error: "Notification id or all is required" }, { status: 422 });
  await db.notification.updateMany({ where: { userId: user.id, ...(input.data.id ? { id: input.data.id } : {}), readAt: null }, data: { readAt: new Date() } });
  return NextResponse.json({ success: true });
}
