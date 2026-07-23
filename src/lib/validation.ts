import { z } from "zod";

export const createProjectSchema = z.object({
  organizationId: z.string().min(1),
  name: z.string().trim().min(2).max(80),
  key: z.string().trim().min(2).max(10).regex(/^[A-Z][A-Z0-9]*$/),
  description: z.string().trim().max(500).optional(),
});

export const createIssueSchema = z.object({
  projectId: z.string().min(1),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().max(20_000).optional(),
  type: z.enum(["TASK", "STORY", "BUG", "EPIC"]).default("TASK"),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  assigneeId: z.string().min(1).nullable().optional(),
  parentId: z.string().min(1).nullable().optional(),
  statusId: z.string().min(1).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  points: z.number().int().min(0).max(100).default(0),
});

export const updateIssueSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().max(20_000).nullable().optional(),
  type: z.enum(["TASK", "STORY", "BUG", "EPIC"]),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]),
  statusId: z.string().min(1),
  assigneeId: z.string().min(1).nullable().optional(),
  parentId: z.string().min(1).nullable().optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  points: z.number().int().min(0).max(100),
  version: z.number().int().positive(),
});

export const testCaseSchema = z.object({
  title: z.string().trim().min(3).max(200),
  preconditions: z.string().trim().max(5_000).optional(),
  steps: z.array(z.string().trim().min(1).max(1_000)).min(1).max(50),
  expectedResult: z.string().trim().min(3).max(5_000),
  status: z.enum(["DRAFT", "READY", "PASSED", "FAILED", "BLOCKED"]).default("DRAFT"),
});

export const onboardingSchema = z.object({
  organizationId: z.string().min(1),
  projectId: z.string().min(1),
  profile: z.object({
    name: z.string().trim().min(2).max(80),
    jobTitle: z.string().trim().min(2).max(80),
  }),
  organization: z.object({
    name: z.string().trim().min(2).max(80),
    industry: z.string().trim().min(2).max(80),
    sizeBand: z.enum(["JUST_ME", "2_10", "11_50", "51_200", "201_PLUS"]),
  }),
  project: z.object({
    name: z.string().trim().min(2).max(80),
    key: z.string().trim().min(2).max(10).regex(/^[A-Z][A-Z0-9]*$/),
    description: z.string().trim().max(500),
  }),
  teammates: z.array(z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().transform((value) => value.toLowerCase()),
    organizationRole: z.enum(["ADMIN", "MEMBER"]),
    projectRole: z.enum(["LEAD", "MEMBER", "VIEWER"]),
  })).max(20),
});
