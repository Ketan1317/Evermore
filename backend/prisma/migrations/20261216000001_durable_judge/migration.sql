ALTER TABLE "Submission"
  ADD COLUMN IF NOT EXISTS "judgeSpec" JSONB,
  ADD COLUMN IF NOT EXISTS "passedCount" INTEGER,
  ADD COLUMN IF NOT EXISTS "testCount" INTEGER,
  ADD COLUMN IF NOT EXISTS "requestKey" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "Submission_userId_requestKey_key" ON "Submission"("userId", "requestKey");

