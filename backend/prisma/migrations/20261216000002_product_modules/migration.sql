BEGIN;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'UserRole' AND typnamespace = current_schema()::regnamespace) THEN
    CREATE TYPE "UserRole" AS ENUM ('USER', 'SETTER', 'ADMIN');
  END IF;
END $$;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "role" "UserRole" NOT NULL DEFAULT 'USER';
ALTER TABLE "Problem" ADD COLUMN IF NOT EXISTS "editorial" TEXT;
CREATE TABLE "Contest" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "allowVirtual" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "Contest_startsAt_idx" ON "Contest"("startsAt");
CREATE TABLE "ContestProblem" (
  "contestId" TEXT NOT NULL REFERENCES "Contest"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "problemId" TEXT NOT NULL REFERENCES "Problem"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "position" INTEGER NOT NULL,
  "points" INTEGER NOT NULL,
  PRIMARY KEY ("contestId", "problemId")
);
CREATE UNIQUE INDEX "ContestProblem_contestId_position_key" ON "ContestProblem"("contestId", "position");
CREATE TABLE "ContestRegistration" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "contestId" TEXT NOT NULL REFERENCES "Contest"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "opensAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "virtual" BOOLEAN NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "ContestRegistration_contestId_userId_virtual_key" ON "ContestRegistration"("contestId", "userId", "virtual");
CREATE INDEX "ContestRegistration_userId_idx" ON "ContestRegistration"("userId");
ALTER TABLE "Submission" ADD COLUMN "registrationId" TEXT REFERENCES "ContestRegistration"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Submission_registrationId_idx" ON "Submission"("registrationId");

CREATE TABLE "Notification" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "kind" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "href" TEXT,
  "key" TEXT NOT NULL UNIQUE,
  "readAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");
COMMIT;

