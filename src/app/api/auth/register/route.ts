import { NextResponse } from "next/server";
import { z } from "zod";
import { registerAccount } from "@/lib/accounts";
import { sendVerificationEmail } from "@/lib/email";

const schema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  password: z.string().min(12).max(200).regex(/[a-z]/, "Add a lowercase letter").regex(/[A-Z]/, "Add an uppercase letter").regex(/[0-9]/, "Add a number"),
  returnTo: z.string().optional(),
});

export async function POST(request: Request) {
  const input = schema.safeParse(await request.json());
  if (!input.success) return NextResponse.json({ error: "Check your name, email, and password requirements.", details: input.error.flatten() }, { status: 422 });
  let account: Awaited<ReturnType<typeof registerAccount>>;
  try {
    account = await registerAccount(input.data);
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && error.code === "P2002") return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
    return NextResponse.json({ error: "Account creation is unavailable. Check the database connection." }, { status: 503 });
  }
  const returnTo = input.data.returnTo?.startsWith("/") && !input.data.returnTo.startsWith("//") ? input.data.returnTo : "/";
  const verificationUrl = `${new URL(request.url).origin}/api/auth/verify-email?token=${encodeURIComponent(account.rawToken)}&returnTo=${encodeURIComponent(returnTo)}`;
  let emailDelivery: "sent" | "failed" = "sent";
  try {
    await sendVerificationEmail({ to: account.user.email, name: account.user.name, verificationUrl });
  } catch (error) {
    emailDelivery = "failed";
    console.error("Unable to send Trackline verification email", error);
  }
  return NextResponse.json({ success: true, emailDelivery, message: emailDelivery === "sent" ? "Check your email to verify your account." : "Your account was created, but the verification email could not be sent. Use resend after Gmail SMTP is configured.", ...(process.env.NODE_ENV !== "production" ? { verificationUrl } : {}) }, { status: 201 });
}
