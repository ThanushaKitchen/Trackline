import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createProjectSchema } from "@/lib/validation";
import { getCurrentUser } from "@/lib/auth";
import { organizationForUser, organizationManagerForUser } from "@/lib/permissions";

export async function GET(request: Request) {
  const authUser = await getCurrentUser();
  if (!authUser) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const organizationId = new URL(request.url).searchParams.get("organizationId");
  if (!organizationId) return NextResponse.json({ error: "organizationId is required" }, { status: 400 });
  if (!(await organizationForUser(authUser.id, organizationId))) return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  const projects = await db.project.findMany({ where: { organizationId }, orderBy: { createdAt: "desc" } });
  return NextResponse.json({ data: projects });
}

export async function POST(request: Request) {
  const authUser = await getCurrentUser();
  if (!authUser) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const input = createProjectSchema.safeParse(await request.json());
  if (!input.success) return NextResponse.json({ error: "Invalid request", details: input.error.flatten() }, { status: 422 });
  if (!(await organizationManagerForUser(authUser.id, input.data.organizationId))) return NextResponse.json({ error: "Only organization owners and admins can create projects" }, { status: 403 });
  const project = await db.$transaction(async (tx) => tx.project.create({
    data: {
      ...input.data,
      statuses: { create: [
        { name: "Backlog", category: "BACKLOG", position: 0 },
        { name: "To do", category: "TODO", position: 1 },
        { name: "In progress", category: "IN_PROGRESS", position: 2 },
        { name: "In review", category: "IN_PROGRESS", position: 3 },
        { name: "Done", category: "DONE", position: 4 },
      ] },
      members: { create: { userId: authUser.id, role: "LEAD" } },
    },
    include: { statuses: true },
  }));
  return NextResponse.json({ data: project }, { status: 201 });
}
