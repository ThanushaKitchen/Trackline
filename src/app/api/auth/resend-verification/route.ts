import { NextResponse } from "next/server";
import { z } from "zod";
import { refreshEmailVerificationToken } from "@/lib/accounts";
import { sendVerificationEmail } from "@/lib/email";

const schema = z.object({ email: z.string().trim().email().transform((value) => value.toLowerCase()) });

export async function POST(request: Request) {
  const input = schema.safeParse(await request.json());
  if (!input.success) return NextResponse.json({ error: "Enter a valid email address." }, { status: 422 });
  try {
    const result = await refreshEmailVerificationToken(input.data.email);
    if (result?.rawToken) {
      const verificationUrl = `${new URL(request.url).origin}/api/auth/verify-email?token=${encodeURIComponent(result.rawToken)}&returnTo=%2F`;
      await sendVerificationEmail({ to: result.user.email, name: result.user.name, verificationUrl });
    }
    return NextResponse.json({ success: true, message: "If this account still needs verification, a fresh email has been sent. Please wait one minute before requesting another." });
  } catch (error) {
    console.error("Unable to resend Trackline verification email", error);
    return NextResponse.json({ error: "Verification email is temporarily unavailable. Check the Gmail SMTP configuration and try again." }, { status: 503 });
  }
}
