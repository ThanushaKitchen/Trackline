import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { SESSION_COOKIE } from "@/lib/security/auth-constants";

export { SESSION_COOKIE };
const SESSION_DAYS = 14;
export type AuthUser = { id: string; email: string; name: string; jobTitle: string | null; avatarUrl: string | null; onboardingCompleted: boolean };

export function hashToken(token: string) { return createHash("sha256").update(token).digest("hex"); }
function authSecret() { return process.env.AUTH_SECRET || (process.env.NODE_ENV === "production" ? "" : "trackline-development-only-secret"); }

export async function createDatabaseSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.session.create({ data: { userId, tokenHash: hashToken(token), expiresAt } });
  await setSessionCookie(token, expiresAt);
}

export async function createDemoSession() {
  const expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000);
  const payload = Buffer.from(JSON.stringify({ sub: "demo-user", email: "demo@trackline.dev", name: "Dheeraj K", exp: expiresAt.getTime() })).toString("base64url");
  const signature = createHmac("sha256", authSecret()).update(payload).digest("base64url");
  await setSessionCookie(`demo.${payload}.${signature}`, expiresAt);
}

async function setSessionCookie(token: string, expires: Date) {
  const store = await cookies();
  store.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires });
}

export async function clearSession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token && !token.startsWith("demo.")) await db.session.deleteMany({ where: { tokenHash: hashToken(token) } }).catch(() => undefined);
  store.delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  if (token.startsWith("demo.")) return verifyDemoToken(token);
  const session = await db.session.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } }).catch(() => null);
  if (!session || session.expiresAt <= new Date()) return null;
  return { id: session.user.id, email: session.user.email, name: session.user.name, jobTitle: session.user.jobTitle, avatarUrl: session.user.avatarUrl, onboardingCompleted: Boolean(session.user.onboardingCompletedAt) };
}

function verifyDemoToken(token: string): AuthUser | null {
  if (process.env.NODE_ENV === "production") return null;
  const [, payload, supplied] = token.split(".");
  if (!payload || !supplied) return null;
  const expected = createHmac("sha256", authSecret()).update(payload).digest("base64url");
  const a = Buffer.from(supplied); const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const decoded = JSON.parse(Buffer.from(payload, "base64url").toString()) as { sub: string; email: string; name: string; exp: number };
  if (decoded.exp <= Date.now()) return null;
  return { id: decoded.sub, email: decoded.email, name: decoded.name, jobTitle: "Project owner", avatarUrl: null, onboardingCompleted: true };
}
