import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";

export type OAuthProvider = "google" | "github";

export function providerCredentials(provider: OAuthProvider) {
  return provider === "google"
    ? { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET }
    : { clientId: process.env.GITHUB_CLIENT_ID, clientSecret: process.env.GITHUB_CLIENT_SECRET };
}

export async function createAuthorizationUrl(provider: OAuthProvider, origin: string, returnTo = "/") {
  const credentials = providerCredentials(provider);
  if (!credentials.clientId || !credentials.clientSecret) return null;
  const state = randomBytes(24).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const redirectUri = `${origin}/api/auth/oauth/${provider}/callback`;
  const store = await cookies();
  const cookieOptions = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 600 };
  store.set(`trackline_oauth_state_${provider}`, state, cookieOptions);
  store.set(`trackline_oauth_verifier_${provider}`, verifier, cookieOptions);
  store.set(`trackline_oauth_return_${provider}`, safeReturnTo(returnTo), cookieOptions);
  if (provider === "google") {
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.search = new URLSearchParams({ client_id: credentials.clientId, redirect_uri: redirectUri, response_type: "code", scope: "openid email profile", state, code_challenge: challenge, code_challenge_method: "S256", prompt: "select_account" }).toString();
    return url;
  }
  const url = new URL("https://github.com/login/oauth/authorize");
  url.search = new URLSearchParams({ client_id: credentials.clientId, redirect_uri: redirectUri, scope: "read:user user:email", state }).toString();
  return url;
}

export async function consumeOAuthReturnTo(provider: OAuthProvider) {
  const store = await cookies(); const value = store.get(`trackline_oauth_return_${provider}`)?.value; store.delete(`trackline_oauth_return_${provider}`); return safeReturnTo(value ?? "/");
}

function safeReturnTo(value: string) { return value.startsWith("/") && !value.startsWith("//") ? value : "/"; }

export async function exchangeOAuthCode(provider: OAuthProvider, origin: string, code: string, state: string) {
  const credentials = providerCredentials(provider);
  if (!credentials.clientId || !credentials.clientSecret) throw new Error("Provider is not configured");
  const store = await cookies();
  const expectedState = store.get(`trackline_oauth_state_${provider}`)?.value;
  const verifier = store.get(`trackline_oauth_verifier_${provider}`)?.value;
  store.delete(`trackline_oauth_state_${provider}`); store.delete(`trackline_oauth_verifier_${provider}`);
  if (!expectedState || expectedState !== state) throw new Error("OAuth state verification failed");
  const redirectUri = `${origin}/api/auth/oauth/${provider}/callback`;
  const tokenUrl = provider === "google" ? "https://oauth2.googleapis.com/token" : "https://github.com/login/oauth/access_token";
  const body: Record<string, string> = { client_id: credentials.clientId, client_secret: credentials.clientSecret, code, redirect_uri: redirectUri, grant_type: "authorization_code" };
  if (provider === "google" && verifier) body.code_verifier = verifier;
  const tokenResponse = await fetch(tokenUrl, { method: "POST", headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body) });
  const token = await tokenResponse.json() as { access_token?: string; error?: string };
  if (!tokenResponse.ok || !token.access_token) throw new Error(token.error || "OAuth token exchange failed");
  return provider === "google" ? googleProfile(token.access_token) : githubProfile(token.access_token);
}

async function googleProfile(accessToken: string) {
  const response = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${accessToken}` } });
  const profile = await response.json() as { sub: string; email: string; email_verified: boolean; name?: string; picture?: string };
  if (!response.ok || !profile.email_verified) throw new Error("Google email is not verified");
  return { providerAccountId: profile.sub, email: profile.email.toLowerCase(), name: profile.name || profile.email.split("@")[0], avatarUrl: profile.picture ?? null };
}

async function githubProfile(accessToken: string) {
  const headers = { Authorization: `Bearer ${accessToken}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
  const response = await fetch("https://api.github.com/user", { headers });
  const profile = await response.json() as { id: number; login: string; name?: string; email?: string; avatar_url?: string };
  if (!response.ok) throw new Error("GitHub profile request failed");
  let email = profile.email;
  if (!email) {
    const emailResponse = await fetch("https://api.github.com/user/emails", { headers });
    const emails = await emailResponse.json() as Array<{ email: string; primary: boolean; verified: boolean }>;
    email = emails.find((item) => item.primary && item.verified)?.email ?? emails.find((item) => item.verified)?.email;
  }
  if (!email) throw new Error("A verified GitHub email is required");
  return { providerAccountId: String(profile.id), email: email.toLowerCase(), name: profile.name || profile.login, avatarUrl: profile.avatar_url ?? null };
}
