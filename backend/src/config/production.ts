import { accessSync, constants } from "node:fs";
import { additionalFrontendOrigins } from "./frontend-origins.js";

const production = process.env.NODE_ENV === "production";

export class DeploymentConfigurationError extends Error {}

export function validateProduction(services: "api" | "worker") {
  if (!production) return;
  if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === "0") {
    throw new DeploymentConfigurationError("TLS certificate verification must be enabled.");
  }

  const database = productionUrl("DATABASE_URL", ["postgresql:", "postgres:"]);
  if (database.searchParams.get("sslmode") !== "verify-full" ||
      !process.env.NODE_EXTRA_CA_CERTS?.trim() ||
      ["sslrootcert", "sslcert", "sslkey", "uselibpqcompat"].some(key => database.searchParams.has(key))) {
    throw new DeploymentConfigurationError("Use sslmode=verify-full and NODE_EXTRA_CA_CERTS for PostgreSQL.");
  }
  try {
    accessSync(process.env.NODE_EXTRA_CA_CERTS, constants.R_OK);
  } catch {
    throw new DeploymentConfigurationError("NODE_EXTRA_CA_CERTS must point to a readable Aiven CA file.");
  }
  productionUrl("REDIS_URL", ["rediss:"]);
  const runner = productionUrl("JUDGE0_API_URL", ["https:"]);
  if (runner.origin !== process.env.JUDGE0_API_URL?.replace(/\/$/, "")) {
    throw new DeploymentConfigurationError("Set JUDGE0_API_URL to the HTTPS Judge0 API origin.");
  }
  if (services === "worker") return;

  const mongo = productionUrl("MONGODB_URI", ["mongodb+srv:"]);
  for (const [key, value] of mongo.searchParams) {
    const name = key.toLowerCase();
    if ((["tls", "ssl"].includes(name) && value.toLowerCase() !== "true") ||
        (["tlsinsecure", "tlsallowinvalidcertificates", "tlsallowinvalidhostnames"].includes(name) && value.toLowerCase() !== "false")) {
      throw new DeploymentConfigurationError("Atlas must use TLS with certificate and hostname verification.");
    }
  }
  for (const name of ["FRONTEND_URL", "BACKEND_URL"]) {
    const input = process.env[name];
    const url = input && URL.canParse(input) ? new URL(input) : undefined;
    if (!url || url.protocol !== "https:" || url.origin !== input) {
      throw new DeploymentConfigurationError(name + " must be an HTTPS origin without a trailing slash.");
    }
  }
  for (const origin of additionalFrontendOrigins()) {
    const url = URL.canParse(origin) ? new URL(origin) : undefined;
    if (!url || url.protocol !== "https:" || url.origin !== origin) {
      throw new DeploymentConfigurationError("FRONTEND_ALLOWED_ORIGINS must contain HTTPS origins without trailing slashes.");
    }
  }

  for (const provider of ["GOOGLE", "GITHUB"]) {
    if (Boolean(process.env[provider + "_CLIENT_ID"]?.trim()) !== Boolean(process.env[provider + "_CLIENT_SECRET"]?.trim())) {
      throw new DeploymentConfigurationError("Configure both " + provider + " OAuth credentials.");
    }
  }
}

function productionUrl(name: string, protocols: string[]) {
  const input = process.env[name];
  const url = input && URL.canParse(input) ? new URL(input) : undefined;
  if (!url || !url.hostname || !protocols.includes(url.protocol)) {
    throw new DeploymentConfigurationError(name + " is missing or uses an unsupported URL scheme.");
  }
  return url;
}
