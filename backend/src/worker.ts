import "dotenv/config";
import { once } from "node:events";
import { validateProduction } from "./config/production.js";
import { checkJudge0Startup, startupFailure, startupStep } from "./config/startup.js";
import { connectPostgres, disconnectPostgres } from "./config/prisma.js";
import { ensureRedisServer, stopRedis } from "./config/redis.js";
import { startExecutionWorker, stopExecutionWorker } from "./services/execution/execution.worker.js";

async function main() {
  await startupStep("Configuration", () => validateProduction("worker"));
  await startupStep("PostgreSQL", connectPostgres);
  await startupStep("Redis", ensureRedisServer);
  await checkJudge0Startup();
  await startupStep("Execution worker", () => once(startExecutionWorker(), "ready", { signal: AbortSignal.timeout(10_000) }));

  const shutdown = async () => {
    try {
      await stopExecutionWorker();
      await stopRedis();
      await disconnectPostgres();
      process.exit(0);
    } catch {
      console.error("[Worker] Shutdown failed.");
      process.exit(1);
    }
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

void main().catch(error => startupFailure("Evermore worker", error));
