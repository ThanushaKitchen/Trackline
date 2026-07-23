import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { hashToken } from "@/lib/auth";
import { hashPassword } from "@/lib/security/password";
import type { Prisma } from "@/generated/prisma/client";

export async function registerAccount(input: { name: string; email: string; password: string }) {
  const rawToken = randomBytes(32).toString("base64url");
  const passwordHash = await hashPassword(input.password);
  const user = await db.$transaction(async (tx) => {
    const created = await tx.user.create({ data: { name: input.name, email: input.email, passwordHash } });
    await createStarterWorkspace(tx, created.id, input.name, input.email);
    await tx.emailVerificationToken.create({ data: { userId: created.id, tokenHash: hashToken(rawToken), expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) } });
    return created;
  });
  return { user, rawToken };
}

export async function refreshEmailVerificationToken(email: string) {
  const user = await db.user.findUnique({ where: { email }, include: { emailVerificationTokens: { orderBy: { createdAt: "desc" }, take: 1 } } });
  if (!user || user.emailVerifiedAt) return null;
  const latest = user.emailVerificationTokens[0];
  if (latest && Date.now() - latest.createdAt.getTime() < 60_000) return { user, rawToken: null };
  const rawToken = randomBytes(32).toString("base64url");
  await db.$transaction([
    db.emailVerificationToken.deleteMany({ where: { userId: user.id } }),
    db.emailVerificationToken.create({ data: { userId: user.id, tokenHash: hashToken(rawToken), expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) } }),
  ]);
  return { user, rawToken };
}

export async function provisionOAuthAccount(input: { provider: "google" | "github"; providerAccountId: string; email: string; name: string; avatarUrl: string | null }) {
  return db.$transaction(async (tx) => {
    const linked = await tx.oAuthAccount.findUnique({ where: { provider_providerAccountId: { provider: input.provider, providerAccountId: input.providerAccountId } }, include: { user: true } });
    if (linked) return linked.user;
    let user = await tx.user.findUnique({ where: { email: input.email } });
    if (!user) {
      user = await tx.user.create({ data: { email: input.email, name: input.name, avatarUrl: input.avatarUrl, emailVerifiedAt: new Date() } });
      await createStarterWorkspace(tx, user.id, input.name, input.email);
    } else if (!user.emailVerifiedAt) user = await tx.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date(), avatarUrl: user.avatarUrl ?? input.avatarUrl } });
    await tx.oAuthAccount.create({ data: { userId: user.id, provider: input.provider, providerAccountId: input.providerAccountId } });
    return user;
  });
}

// Prisma transaction clients expose the same model operations used below.
async function createStarterWorkspace(tx: Prisma.TransactionClient, userId: string, name: string, email: string) {
  const firstName = name.trim().split(/\s+/)[0] || "My";
  const organization = await tx.organization.create({ data: { name: `${firstName}'s Workspace`, slug: `${email.split("@")[0].replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-${randomBytes(3).toString("hex")}`, members: { create: { userId, role: "OWNER" } } } });
  await tx.project.create({ data: { organizationId: organization.id, name: "My First Project", key: "TL", description: "Plan, prioritize, and ship your team's work.", members: { create: { userId, role: "LEAD" } }, statuses: { create: [
    { name: "Backlog", category: "BACKLOG", position: 0 },
    { name: "To do", category: "TODO", position: 1 },
    { name: "In progress", category: "IN_PROGRESS", position: 2 },
    { name: "In review", category: "IN_PROGRESS", position: 3 },
    { name: "Done", category: "DONE", position: 4 },
  ] } } });
}
