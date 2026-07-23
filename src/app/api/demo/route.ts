import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { demoBoard } from "@/lib/demo-data";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authUser = await getCurrentUser();
  if (!authUser) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  try {
    const projectId = new URL(request.url).searchParams.get("projectId");
    const project = await Promise.race([db.project.findFirst({
      where: { ...(projectId ? { id: projectId } : {}), ...(authUser.id === "demo-user" ? {} : { OR: [{ members: { some: { userId: authUser.id } } }, { organization: { members: { some: { userId: authUser.id } } } }] }) },
      orderBy: { createdAt: "asc" },
      include: {
        organization: true,
        statuses: { orderBy: { position: "asc" } },
        sprints: { where: { isActive: true }, take: 1 },
        members: { include: { user: true } },
        issues: { include: { status: true, assignee: true, children: { include: { status: true } }, testCases: { orderBy: { createdAt: "asc" } }, _count: { select: { comments: true } } }, orderBy: { rank: "asc" } },
      },
    }), new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Database connection timed out")), 3000))]);
    if (!project) return projectId ? NextResponse.json({ error: "Project not found" }, { status: 404 }) : NextResponse.json({ data: demoBoard, source: "fallback" });
    const members = project.members.map(({ user }) => ({ id: user.id, name: user.name, initials: initials(user.name), color: "purple" }));
    const activeSprint = project.sprints[0];
    const issues = project.issues.map((issue) => ({
      id: issue.id, key: `${project.key}-${issue.number}`, title: issue.title, description: issue.description ?? "",
      status: slugStatus(issue.status.name), points: issue.points, assignee: issue.assignee ? initials(issue.assignee.name) : "—",
      type: issue.type, priority: issue.priority, comments: issue._count.comments, version: issue.version, createdAt: issue.createdAt.toISOString(), dueDate: issue.dueDate?.toISOString() ?? null,
      parentId: issue.parentId, childTotal: issue.children.length, childDone: issue.children.filter((child) => child.status.category === "DONE").length,
      testCases: issue.testCases.map((testCase) => ({ ...testCase, preconditions: testCase.preconditions ?? "", steps: Array.isArray(testCase.steps) ? testCase.steps : [] })),
    }));
    return NextResponse.json({ data: {
      organization: { id: project.organization.id, name: project.organization.name, subtitle: "Software team" },
      project: { id: project.id, key: project.key, name: project.name, description: project.description ?? "" },
      sprint: { name: activeSprint?.name ?? "Current sprint", number: 8, endsLabel: activeSprint ? `Ends ${activeSprint.endsAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : "", startsAt: activeSprint?.startsAt.toISOString(), endsAt: activeSprint?.endsAt.toISOString(), completedPoints: issues.filter((issue) => issue.status === "DONE").reduce((sum, issue) => sum + issue.points, 0), totalPoints: issues.reduce((sum, issue) => sum + issue.points, 0) },
      members, columns: project.statuses.map((status) => ({ id: slugStatus(status.name), dbId: status.id, name: status.name, color: status.category === "DONE" ? "green" : status.name === "In review" ? "amber" : status.category === "IN_PROGRESS" ? "purple" : "gray" })), issues,
    }, source: "postgres" });
  } catch (error) {
    console.error("Unable to load the Trackline board from PostgreSQL", error);
    return NextResponse.json({ data: demoBoard, source: "fallback" });
  }
}

function initials(name: string) { return name.split(" ").map((part) => part[0]).join("").slice(0, 2); }
function slugStatus(name: string) { return name.toUpperCase().replaceAll(" ", "_"); }
