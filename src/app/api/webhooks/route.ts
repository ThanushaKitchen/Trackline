import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { organizationForUser, projectForUser } from "@/lib/permissions";
import { assertWebhookDestination } from "@/lib/webhooks";

const supportedEvents = ["issue.created", "issue.updated", "issue.transitioned", "comment.created", "test-case.created"] as const;
const schema = z.object({ organizationId: z.string().min(1), projectId: z.string().nullable().optional(), name: z.string().trim().min(2).max(80), url: z.string().url(), events: z.array(z.enum(supportedEvents)).min(1) });

export async function GET(request: Request) {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const organizationId = new URL(request.url).searchParams.get("organizationId"); if (!organizationId || !(await organizationForUser(user.id, organizationId))) return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  return NextResponse.json({ data: await db.webhookSubscription.findMany({ where: { organizationId }, include: { _count: { select: { deliveries: true } } }, orderBy: { createdAt: "desc" } }) });
}

export async function POST(request: Request) {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const input = schema.safeParse(await request.json()); if (!input.success) return NextResponse.json({ error: "Invalid webhook configuration", details: input.error.flatten() }, { status: 422 });
  if (!(await organizationForUser(user.id, input.data.organizationId))) return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  const project = input.data.projectId ? await projectForUser(user.id, input.data.projectId) : null;
  if (input.data.projectId && (!project || project.organizationId !== input.data.organizationId)) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  let url: string; try { url = await assertWebhookDestination(input.data.url); } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid URL" }, { status: 422 }); }
  const created = await db.webhookSubscription.create({ data: { ...input.data, projectId: input.data.projectId ?? null, url, createdById: user.id } });
  return NextResponse.json({ data: created }, { status: 201 });
}
