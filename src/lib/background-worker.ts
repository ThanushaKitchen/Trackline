import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { assertWebhookDestination, webhookSignature } from "@/lib/webhooks";

type EventPayload = { issueId?: string; projectId?: string; organizationId?: string; actorId?: string; [key: string]: unknown };

export async function runBackgroundWorker(limit = 50) {
  const workerId = randomUUID();
  const run = await db.backgroundJobRun.create({ data: { jobName: "outbox-and-webhooks", workerId } });
  let processed = 0; let failed = 0;
  try {
    await db.outboxEvent.updateMany({ where: { status: "PROCESSING", lockedAt: { lt: new Date(Date.now() - 5 * 60 * 1000) } }, data: { status: "PENDING", lockedAt: null, lockedBy: null } });
    const candidates = await db.outboxEvent.findMany({ where: { status: { in: ["PENDING", "FAILED"] }, attempts: { lt: 5 }, nextAttemptAt: { lte: new Date() } }, orderBy: { createdAt: "asc" }, take: limit });
    for (const event of candidates) {
      const claimed = await db.outboxEvent.updateMany({ where: { id: event.id, status: { in: ["PENDING", "FAILED"] }, lockedAt: null }, data: { status: "PROCESSING", lockedAt: new Date(), lockedBy: workerId, attempts: { increment: 1 } } });
      if (!claimed.count) continue;
      try { await materializeEvent(event.id); processed += 1; }
      catch (error) { failed += 1; const attempts = event.attempts + 1; await db.outboxEvent.update({ where: { id: event.id }, data: { status: attempts >= 5 ? "FAILED" : "PENDING", nextAttemptAt: new Date(Date.now() + Math.min(60, 2 ** attempts) * 60_000), lockedAt: null, lockedBy: null, lastError: error instanceof Error ? error.message.slice(0, 1000) : "Unknown error" } }); }
    }
    const deliveries = await dispatchWebhookDeliveries(limit);
    await db.backgroundJobRun.update({ where: { id: run.id }, data: { status: "COMPLETED", scanned: candidates.length, processed, failed, finishedAt: new Date(), details: { webhookDeliveries: deliveries } } });
    return { workerId, scanned: candidates.length, processed, failed, webhookDeliveries: deliveries };
  } catch (error) {
    await db.backgroundJobRun.update({ where: { id: run.id }, data: { status: "FAILED", processed, failed: failed + 1, finishedAt: new Date(), details: { error: error instanceof Error ? error.message : "Unknown error" } } });
    throw error;
  }
}

async function materializeEvent(eventId: string) {
  const event = await db.outboxEvent.findUniqueOrThrow({ where: { id: eventId } }); const payload = event.payload as EventPayload;
  const safePayload = event.payload as Prisma.InputJsonValue;
  const issueId = payload.issueId ?? (event.topic.startsWith("issue.") || event.topic === "comment.created" ? event.aggregateId : undefined);
  const issue = issueId ? await db.issue.findUnique({ where: { id: issueId }, include: { project: { include: { members: true, organization: true } }, watchers: true, assignee: true, reporter: true } }) : null;
  if (!issue) throw new Error(`Issue context not found for ${event.topic}`);
  const organizationId = payload.organizationId ?? issue.project.organizationId; const actorId = typeof payload.actorId === "string" ? payload.actorId : null;
  const recipients = new Set([...issue.project.members.map((item) => item.userId), ...issue.watchers.map((item) => item.userId), issue.reporterId, ...(issue.assigneeId ? [issue.assigneeId] : [])]); if (actorId) recipients.delete(actorId);
  const key = `${issue.project.key}-${issue.number}`; const description = eventDescription(event.topic, key, issue.title);
  await db.$transaction(async (tx) => {
    await tx.auditLog.upsert({ where: { sourceEventId: event.id }, update: {}, create: { organizationId, projectId: issue.projectId, issueId: issue.id, actorId, sourceEventId: event.id, action: event.topic, entityType: event.topic.startsWith("test-case") ? "TestCase" : event.topic.startsWith("comment") ? "Comment" : "Issue", entityId: event.aggregateId, metadata: safePayload } });
    for (const userId of recipients) await tx.notification.upsert({ where: { sourceEventId_userId: { sourceEventId: event.id, userId } }, update: {}, create: { userId, issueId: issue.id, sourceEventId: event.id, type: event.topic, title: description.title, body: description.body } });
    const subscriptions = await tx.webhookSubscription.findMany({ where: { organizationId, active: true, events: { has: event.topic }, OR: [{ projectId: null }, { projectId: issue.projectId }] } });
    for (const subscription of subscriptions) await tx.webhookDelivery.upsert({ where: { subscriptionId_sourceEventId: { subscriptionId: subscription.id, sourceEventId: event.id } }, update: {}, create: { subscriptionId: subscription.id, sourceEventId: event.id, eventType: event.topic, payload: { id: event.id, type: event.topic, createdAt: event.createdAt.toISOString(), data: safePayload } } });
    await tx.outboxEvent.update({ where: { id: event.id }, data: { status: "COMPLETED", processedAt: new Date(), lockedAt: null, lockedBy: null, lastError: null } });
  });
}

async function dispatchWebhookDeliveries(limit: number) {
  if (!process.env.WEBHOOK_SIGNING_SECRET) return 0;
  const deliveries = await db.webhookDelivery.findMany({ where: { status: { in: ["PENDING", "FAILED"] }, attempts: { lt: 5 }, nextAttemptAt: { lte: new Date() }, subscription: { active: true } }, include: { subscription: true }, orderBy: { createdAt: "asc" }, take: limit }); let delivered = 0;
  for (const delivery of deliveries) {
    const claimed = await db.webhookDelivery.updateMany({ where: { id: delivery.id, status: { in: ["PENDING", "FAILED"] } }, data: { status: "PROCESSING", attempts: { increment: 1 } } }); if (!claimed.count) continue;
    const body = JSON.stringify(delivery.payload);
    try {
      const destination = await assertWebhookDestination(delivery.subscription.url);
      const response = await fetch(destination, { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "Trackline-Webhooks/1.0", "X-Trackline-Event": delivery.eventType, "X-Trackline-Delivery": delivery.id, "X-Trackline-Signature-256": webhookSignature(body) }, body, signal: AbortSignal.timeout(10_000) });
      if (!response.ok) throw new Error(`Webhook returned HTTP ${response.status}`);
      await db.webhookDelivery.update({ where: { id: delivery.id }, data: { status: "DELIVERED", responseCode: response.status, deliveredAt: new Date(), lastError: null } }); delivered += 1;
    } catch (error) { const attempts = delivery.attempts + 1; await db.webhookDelivery.update({ where: { id: delivery.id }, data: { status: "FAILED", nextAttemptAt: new Date(Date.now() + Math.min(60, 2 ** attempts) * 60_000), lastError: error instanceof Error ? error.message.slice(0, 1000) : "Unknown error" } }); }
  }
  return delivered;
}

function eventDescription(topic: string, key: string, title: string) {
  const action = topic === "issue.created" ? "was created" : topic === "issue.updated" ? "was updated" : topic === "issue.transitioned" ? "changed status" : topic === "comment.created" ? "received a comment" : topic === "test-case.created" ? "received a test case" : "changed";
  return { title: `${key} ${action}`, body: title };
}
