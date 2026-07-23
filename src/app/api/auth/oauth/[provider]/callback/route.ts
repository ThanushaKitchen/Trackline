import { NextResponse } from "next/server";
import { consumeOAuthReturnTo, exchangeOAuthCode, type OAuthProvider } from "@/lib/oauth";
import { provisionOAuthAccount } from "@/lib/accounts";
import { createDatabaseSession } from "@/lib/auth";

export async function GET(request: Request, context: { params: Promise<{ provider: string }> }) {
  const { provider } = await context.params;
  const url = new URL(request.url);
  if (provider !== "google" && provider !== "github") return NextResponse.redirect(new URL("/login?error=unsupported_provider", url.origin));
  const code = url.searchParams.get("code"); const state = url.searchParams.get("state");
  if (!code || !state || url.searchParams.has("error")) return NextResponse.redirect(new URL("/login?error=oauth_cancelled", url.origin));
  try {
    const profile = await exchangeOAuthCode(provider as OAuthProvider, url.origin, code, state);
    const user = await provisionOAuthAccount({ provider: provider as OAuthProvider, ...profile });
    await createDatabaseSession(user.id);
    const returnTo = await consumeOAuthReturnTo(provider as OAuthProvider);
    if (!user.onboardingCompletedAt) {
      const onboarding = new URL("/onboarding", url.origin);
      onboarding.searchParams.set("returnTo", returnTo);
      return NextResponse.redirect(onboarding);
    }
    return NextResponse.redirect(new URL(returnTo, url.origin));
  } catch {
    return NextResponse.redirect(new URL("/login?error=oauth_failed", url.origin));
  }
}
