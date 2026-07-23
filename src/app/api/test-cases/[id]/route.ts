import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { issueForUser } from "@/lib/permissions";

const updateSchema = z.object({ status: z.enum(["DRAFT", "READY", "PASSED", "FAILED", "BLOCKED"]) });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const authUser = await getCurrentUser();
  if (!authUser) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { id } = await context.params;
  const testCase = await db.testCase.findUnique({ where: { id }, select: { issueId: true } });
  if (!testCase || !(await issueForUser(authUser.id, testCase.issueId))) return NextResponse.json({ error: "Test case not found" }, { status: 404 });
  const input = updateSchema.safeParse(await request.json());
  if (!input.success) return NextResponse.json({ error: "Invalid status" }, { status: 422 });
  return NextResponse.json({ data: await db.testCase.update({ where: { id }, data: input.data }) });
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const authUser = await getCurrentUser();
  if (!authUser) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { id } = await context.params;
  const testCase = await db.testCase.findUnique({ where: { id }, select: { issueId: true } });
  if (!testCase || !(await issueForUser(authUser.id, testCase.issueId))) return NextResponse.json({ error: "Test case not found" }, { status: 404 });
  await db.testCase.delete({ where: { id } });
  return new NextResponse(null, { status: 204 });
}
