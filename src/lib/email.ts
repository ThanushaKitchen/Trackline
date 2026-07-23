import nodemailer, { type Transporter } from "nodemailer";

type VerificationEmail = {
  to: string;
  name: string;
  verificationUrl: string;
};

let transporter: Transporter | null = null;

export function isEmailDeliveryConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASSWORD);
}

export async function sendVerificationEmail(input: VerificationEmail) {
  const client = getTransporter();
  const sender = process.env.EMAIL_FROM?.trim() || process.env.SMTP_USER?.trim();
  if (!sender) throw new Error("EMAIL_FROM or SMTP_USER is required");
  const safeName = escapeHtml(input.name);
  const safeUrl = escapeHtml(input.verificationUrl);

  return client.sendMail({
    from: sender,
    to: input.to,
    subject: "Verify your Trackline account",
    text: `Hello ${input.name},\n\nVerify your Trackline account by opening this link:\n${input.verificationUrl}\n\nThis link expires in 24 hours. If you did not create this account, you can ignore this message.`,
    html: `<!doctype html>
<html lang="en">
  <body style="margin:0;background:#f3f7f4;font-family:Arial,sans-serif;color:#17231c">
    <div style="max-width:560px;margin:32px auto;padding:0 16px">
      <div style="background:#0c1b13;border-radius:16px 16px 0 0;padding:24px;color:white">
        <div style="font-size:22px;font-weight:700">Trackline</div>
        <div style="margin-top:4px;color:#91b8a2;font-size:13px">Keep work on one clear track</div>
      </div>
      <div style="background:white;border:1px solid #dce7e0;border-top:0;border-radius:0 0 16px 16px;padding:32px">
        <h1 style="margin:0;font-size:24px">Verify your email</h1>
        <p style="margin:18px 0 0;line-height:1.6;color:#58675e">Hello ${safeName}, click the button below to activate your Trackline account.</p>
        <a href="${safeUrl}" style="display:inline-block;margin-top:24px;border-radius:10px;background:#177a50;color:white;text-decoration:none;font-size:14px;font-weight:700;padding:14px 22px">Verify my Trackline account</a>
        <p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:#7a887f">This secure link expires in 24 hours. If you did not create this account, you can ignore this email.</p>
      </div>
    </div>
  </body>
</html>`,
  });
}

function getTransporter() {
  if (transporter) return transporter;
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASSWORD;
  const port = Number(process.env.SMTP_PORT || "465");
  if (!host || !user || !pass) throw new Error("Gmail SMTP is not configured");
  if (!Number.isInteger(port) || port <= 0) throw new Error("SMTP_PORT must be a valid port number");
  const secure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : port === 465;
  transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  return transporter;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[character]!);
}
