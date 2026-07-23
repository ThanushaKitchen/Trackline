ALTER TABLE "User"
ADD COLUMN "jobTitle" TEXT,
ADD COLUMN "onboardingCompletedAt" TIMESTAMP(3);

ALTER TABLE "Organization"
ADD COLUMN "industry" TEXT,
ADD COLUMN "sizeBand" TEXT;

ALTER TABLE "OrganizationInvitation"
ADD COLUMN "invitedName" TEXT,
ADD COLUMN "projectRole" "ProjectRole" NOT NULL DEFAULT 'MEMBER';

-- Existing workspaces are already configured. Only accounts created after this
-- migration should be taken through first-login setup automatically.
UPDATE "User"
SET "onboardingCompletedAt" = CURRENT_TIMESTAMP
WHERE EXISTS (
  SELECT 1 FROM "OrganizationMember"
  WHERE "OrganizationMember"."userId" = "User"."id"
);
