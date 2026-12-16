import "dotenv/config";
import pg from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.warn("⚠️ Warning: DATABASE_URL is not set. PostgreSQL operations will fail.");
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

export const connectPostgres = async () => {
  try {
    if (!connectionString) throw new Error("DATABASE_URL is required");
    await prisma.$queryRaw`SELECT 1`;
    console.log("[PostgreSQL] Connected successfully via Prisma");
    return prisma;
  } catch (error) {
    console.error("PostgreSQL connection failed");
    throw error;
  }
};

export const disconnectPostgres = async (): Promise<void> => {
  try {
    await prisma.$disconnect();
    console.log("[PostgreSQL] Disconnected.");
  } catch (error) {
    console.error("[PostgreSQL] Disconnect error:", error);
  }
};

export { pool };
export default prisma;
