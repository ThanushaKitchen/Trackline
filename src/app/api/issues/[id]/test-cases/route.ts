import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { testCaseSchema } from "@/lib/validation";
import { getCurrentUser } from "@/lib/auth";
import { issueForUser } from "@/lib/permissions";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const authUser = await getCurrentUser();
  if (!authUser) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { id } = await context.params;
  if (!(await issueForUser(authUser.id, id))) return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  return NextResponse.json({ data: await db.testCase.findMany({ where: { issueId: id }, orderBy: { createdAt: "asc" } }) });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const authUser = await getCurrentUser();
  if (!authUser) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { id } = await context.params;
  const input = testCaseSchema.safeParse(await request.json());
  if (!input.success) return NextResponse.json({ error: "Invalid test case", details: input.error.flatten() }, { status: 422 });
  if (!(await issueForUser(authUser.id, id))) return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  const testCase = await db.testCase.create({ data: { issueId: id, ...input.data, creatorId: authUser.id } });
  await db.outboxEvent.create({ data: { topic: "test-case.created", aggregateId: testCase.id, payload: { issueId: id, testCaseId: testCase.id, actorId: authUser.id } } });
  return NextResponse.json({ data: testCase }, { status: 201 });
}
