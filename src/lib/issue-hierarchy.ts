import { db } from "@/lib/db";

type IssueKind = "EPIC" | "STORY" | "TASK" | "BUG";

const allowedParent: Record<IssueKind, IssueKind | null> = {
  EPIC: null,
  STORY: "EPIC",
  TASK: "STORY",
  BUG: "TASK",
};

export async function validateIssueParent(input: { projectId: string; issueId?: string; type: IssueKind; parentId?: string | null }) {
  if (!input.parentId) return null;
  if (input.parentId === input.issueId) return "An issue cannot be its own parent.";
  const expected = allowedParent[input.type];
  if (!expected) return "Epics cannot be placed under another issue.";
  const parent = await db.issue.findFirst({ where: { id: input.parentId, projectId: input.projectId }, select: { id: true, type: true, title: true } });
  if (!parent) return "The selected parent does not belong to this project.";
  if (parent.type !== expected) return `${input.type === "STORY" ? "Stories" : input.type === "TASK" ? "Tasks" : "Bugs"} must be placed under a ${expected.toLowerCase()}.`;
  return null;
}

export async function unfinishedChildCount(issueId: string) {
  return db.issue.count({ where: { parentId: issueId, status: { category: { not: "DONE" } } } });
}

export function parentTypeFor(type: IssueKind) {
  return allowedParent[type];
}
