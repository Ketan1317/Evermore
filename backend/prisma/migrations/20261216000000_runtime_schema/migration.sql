BEGIN;

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "passwordHash" TEXT;
ALTER TABLE "Problem"
  ADD COLUMN IF NOT EXISTS "driverCode" JSONB,
  ADD COLUMN IF NOT EXISTS "hiddenMain" JSONB,
  ADD COLUMN IF NOT EXISTS "functionName" TEXT,
  ADD COLUMN IF NOT EXISTS "className" TEXT DEFAULT 'Solution',
  ADD COLUMN IF NOT EXISTS "params" JSONB,
  ADD COLUMN IF NOT EXISTS "returnType" TEXT,
  ADD COLUMN IF NOT EXISTS "executionMode" TEXT DEFAULT 'FUNCTION';

ALTER TABLE "Battle"
  ADD COLUMN IF NOT EXISTS "stakeAmount" INTEGER NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS "winnerId" TEXT,
  ADD COLUMN IF NOT EXISTS "timeLimitSeconds" INTEGER NOT NULL DEFAULT 900;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'Battle_winnerId_fkey' AND conrelid = '"Battle"'::regclass
  ) THEN
    ALTER TABLE "Battle" ADD CONSTRAINT "Battle_winnerId_fkey"
      FOREIGN KEY ("winnerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CoinTransactionType' AND typnamespace = current_schema()::regnamespace) THEN
    CREATE TYPE "CoinTransactionType" AS ENUM ('BATTLE_STAKE', 'BATTLE_WIN', 'DAILY_REWARD', 'BONUS', 'REFUND');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "CoinTransaction" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "amount" INTEGER NOT NULL,
  "type" "CoinTransactionType" NOT NULL,
  "description" TEXT,
  "battleId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "CoinTransaction_userId_idx" ON "CoinTransaction"("userId");

CREATE TABLE IF NOT EXISTS "Session" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "refreshDigest" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "Session_userId_idx" ON "Session"("userId");

-- Legacy tables and columns are retained for a separate, reviewed data migration.
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "coins" INTEGER NOT NULL DEFAULT 1000;

ALTER TABLE "Submission"
  ADD COLUMN IF NOT EXISTS "stdout" TEXT,
  ADD COLUMN IF NOT EXISTS "stderr" TEXT,
  ADD COLUMN IF NOT EXISTS "compileError" TEXT,
  ADD COLUMN IF NOT EXISTS "exitCode" INTEGER,
  ADD COLUMN IF NOT EXISTS "startedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "completedAt" TIMESTAMP(3);


COMMIT;


