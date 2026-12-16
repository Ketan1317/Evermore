import "dotenv/config";
import prisma, { disconnectPostgres } from "../src/config/prisma.js";

async function main() {
  const input = process.argv[2]?.trim().toLowerCase();
  const role = process.argv[3]?.toUpperCase();
  if (!input || (role !== "USER" && role !== "SETTER" && role !== "ADMIN")) {
    throw new Error("Usage: npm run role -- <username> <USER|SETTER|ADMIN>");
  }
  await prisma.user.update({ where: { username: input }, data: { role } });
  console.log("Role updated for", input);
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "Role update failed");
  process.exitCode = 1;
}).finally(disconnectPostgres);

