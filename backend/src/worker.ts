import "dotenv/config";
import { DeploymentConfigurationError, validateProduction } from "./config/production.js";
import { connectPostgres, disconnectPostgres } from "./config/prisma.js";
import { ensureRedisServer, stopRedis } from "./config/redis.js";
import { startExecutionWorker, stopExecutionWorker } from "./services/execution/execution.worker.js";

async function main() {
  validateProduction("worker");
  console.log("⚙️  Starting Evermore Dedicated Execution Worker Process...");
  await connectPostgres();
  await ensureRedisServer();

  const worker = startExecutionWorker();
  console.log("🚀 Execution Worker is active and listening for code execution jobs...");

  const shutdown = async () => {
    console.log("\n[Worker] Graceful shutdown initiated...");
    await stopExecutionWorker();
    await stopRedis();
    await disconnectPostgres();
    console.log("[Worker] Process exited.");
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("Worker startup failed", err instanceof DeploymentConfigurationError ? err.message : err instanceof Error ? err.name : "Unknown error");
  process.exit(1);
});
