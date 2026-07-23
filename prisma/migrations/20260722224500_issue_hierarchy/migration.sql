ALTER TABLE "Issue" ADD COLUMN "parentId" TEXT;

CREATE INDEX "Issue_parentId_idx" ON "Issue"("parentId");

ALTER TABLE "Issue"
ADD CONSTRAINT "Issue_parentId_fkey"
FOREIGN KEY ("parentId") REFERENCES "Issue"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
