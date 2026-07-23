import { describe, expect, it } from "vitest";
import { createIssueSchema, onboardingSchema, testCaseSchema, updateIssueSchema } from "./validation";
import { hashPassword, verifyPassword } from "./security/password";
import { validateWebhookUrl } from "./webhooks";

describe("issue validation", () => {
  it("accepts Jira-style issue fields during creation", () => {
    const result = createIssueSchema.safeParse({ projectId: "project-1", reporterId: "user-1", title: "Prevent duplicate checkout", type: "BUG", priority: "HIGH", statusId: "in-progress", points: 5 });
    expect(result.success).toBe(true);
  });

  it("rejects invalid story points", () => {
    const result = updateIssueSchema.safeParse({ title: "A valid issue", description: "", type: "STORY", priority: "MEDIUM", statusId: "todo", points: -1, version: 1 });
    expect(result.success).toBe(false);
  });

  it("accepts hierarchy parents and ISO deadlines", () => {
    const result = createIssueSchema.safeParse({ projectId: "project-1", title: "Implement payment retry", type: "TASK", priority: "MEDIUM", parentId: "story-1", dueDate: "2026-08-31", points: 5 });
    expect(result.success).toBe(true);
  });

  it("rejects ambiguous deadline formats", () => {
    const result = createIssueSchema.safeParse({ projectId: "project-1", title: "Implement payment retry", type: "TASK", dueDate: "08/31/2026" });
    expect(result.success).toBe(false);
  });
});

describe("test case validation", () => {
  it("requires at least one executable step and an expected result", () => {
    const invalid = testCaseSchema.safeParse({ creatorId: "user-1", title: "Checkout succeeds", steps: [], expectedResult: "" });
    expect(invalid.success).toBe(false);
  });

  it("accepts a linked test execution record", () => {
    const valid = testCaseSchema.safeParse({ creatorId: "user-1", title: "Checkout succeeds", preconditions: "A product is in the cart", steps: ["Open checkout", "Submit payment"], expectedResult: "An order confirmation appears", status: "READY" });
    expect(valid.success).toBe(true);
  });
});

describe("password security", () => {
  it("hashes and verifies passwords without storing plaintext", async () => {
    const hash = await hashPassword("TracklineDemo123!");
    expect(hash).not.toContain("TracklineDemo123!");
    await expect(verifyPassword("TracklineDemo123!", hash)).resolves.toBe(true);
    await expect(verifyPassword("wrong-password", hash)).resolves.toBe(false);
  });
});

describe("webhook security", () => {
  it("accepts a public HTTPS destination", () => {
    expect(validateWebhookUrl("https://hooks.example.com/trackline")).toBe("https://hooks.example.com/trackline");
  });

  it("rejects insecure and private-network destinations", () => {
    expect(() => validateWebhookUrl("http://hooks.example.com/trackline")).toThrow("HTTPS");
    expect(() => validateWebhookUrl("https://127.0.0.1/trackline")).toThrow("Private network");
  });
});

describe("first-login onboarding", () => {
  it("accepts a company, project, and launch team with separate roles", () => {
    const result = onboardingSchema.safeParse({
      organizationId: "organization-1",
      projectId: "project-1",
      profile: { name: "Dheeraj K", jobTitle: "Founder" },
      organization: { name: "Trackline Labs", industry: "Software", sizeBand: "2_10" },
      project: { name: "Trackline", key: "TL", description: "Ship the first release" },
      teammates: [{ name: "Maya Chen", email: "maya@example.com", organizationRole: "ADMIN", projectRole: "LEAD" }],
    });
    expect(result.success).toBe(true);
  });

  it("rejects an invalid project key and incomplete teammate", () => {
    const result = onboardingSchema.safeParse({
      organizationId: "organization-1",
      projectId: "project-1",
      profile: { name: "Dheeraj K", jobTitle: "Founder" },
      organization: { name: "Trackline Labs", industry: "Software", sizeBand: "2_10" },
      project: { name: "Trackline", key: "track-line", description: "" },
      teammates: [{ name: "M", email: "not-an-email", organizationRole: "MEMBER", projectRole: "MEMBER" }],
    });
    expect(result.success).toBe(false);
  });
});
