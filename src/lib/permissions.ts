import { db } from "@/lib/db";

export async function projectForUser(userId: string, projectId: string) {
  return db.project.findFirst({ where: { id: projectId, OR: [{ members: { some: { userId } } }, { organization: { members: { some: { userId } } } }] }, include: { organization: true } });
}

export async function issueForUser(userId: string, issueId: string) {
  return db.issue.findFirst({ where: { id: issueId, project: { OR: [{ members: { some: { userId } } }, { organization: { members: { some: { userId } } } }] } }, include: { project: { include: { organization: true } } } });
}

export async function organizationForUser(userId: string, organizationId: string) {
  return db.organization.findFirst({ where: { id: organizationId, members: { some: { userId } } } });
}

export async function organizationManagerForUser(userId: string, organizationId: string) {
  return db.organizationMember.findFirst({ where: { organizationId, userId, role: { in: ["OWNER", "ADMIN"] } }, include: { organization: true } });
}
