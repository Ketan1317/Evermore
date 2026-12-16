import "dotenv/config";
import pg from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("[startup] Configuration failed: DATABASE_URL is required.");
  process.exit(1);
}

const pool = new pg.Pool({
  connectionString,
  connectionTimeoutMillis: 5000,
  statement_timeout: 15000,
  max: 10,
  idleTimeoutMillis: 30000,
});

const adapter = new PrismaPg(pool);

const prisma = new PrismaClient({
  adapter,
  omit: { user: { emailVerifiedAt: true } },
});

export const connectPostgres = () => prisma.$queryRaw`SELECT 1`;

export const disconnectPostgres = async (): Promise<void> => {
  try {
    await prisma.$disconnect();
    console.log("[PostgreSQL] Disconnected.");
  } catch {
    console.error("[PostgreSQL] Disconnect failed.");
  }
};

export default prisma;
