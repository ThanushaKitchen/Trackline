import { createHmac } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const blockedHosts = new Set(["localhost", "0.0.0.0", "127.0.0.1", "::1"]);

export function validateWebhookUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== "https:" && !(process.env.NODE_ENV !== "production" && process.env.ALLOW_INSECURE_WEBHOOKS === "true")) throw new Error("Webhook URLs must use HTTPS");
  const host = url.hostname.toLowerCase();
  if (blockedHosts.has(host) || host.endsWith(".local") || isPrivateIp(host)) throw new Error("Private network webhook URLs are not allowed");
  return url.toString();
}

export async function assertWebhookDestination(value: string) {
  const url = new URL(validateWebhookUrl(value));
  const addresses = await lookup(url.hostname, { all: true });
  if (!addresses.length || addresses.some((item) => isPrivateIp(item.address))) throw new Error("Webhook destination resolves to a private network");
  return url.toString();
}

export function webhookSignature(payload: string) {
  const secret = process.env.WEBHOOK_SIGNING_SECRET;
  if (!secret) throw new Error("WEBHOOK_SIGNING_SECRET is not configured");
  return `sha256=${createHmac("sha256", secret).update(payload).digest("hex")}`;
}

function isPrivateIp(host: string) {
  if (!isIP(host)) return false;
  return host.startsWith("10.") || host.startsWith("192.168.") || host.startsWith("127.") || host.startsWith("169.254.") || /^172\.(1[6-9]|2\d|3[01])\./.test(host) || host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80");
}
