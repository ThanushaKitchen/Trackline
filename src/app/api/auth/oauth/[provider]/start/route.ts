import { NextResponse } from "next/server";
import { createAuthorizationUrl, type OAuthProvider } from "@/lib/oauth";

export async function GET(request: Request, context: { params: Promise<{ provider: string }> }) {
  const { provider } = await context.params;
  if (provider !== "google" && provider !== "github") return NextResponse.json({ error: "Unsupported provider" }, { status: 404 });
  const origin = new URL(request.url).origin;
  const url = await createAuthorizationUrl(provider as OAuthProvider, origin, new URL(request.url).searchParams.get("returnTo") ?? "/");
  if (!url) return NextResponse.redirect(new URL("/login?error=provider_not_configured", origin));
  return NextResponse.redirect(url);
}
