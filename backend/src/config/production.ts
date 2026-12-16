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
  productionUrl("REDIS_URL", ["rediss:"]);
  const runner = productionUrl("PISTON_URL", ["https:"]);
  if (runner.pathname !== "/api/v2/execute" || runner.search || runner.hash || runner.username || runner.password ||
      !/^[A-Za-z0-9_-]{32,128}$/.test(process.env.PISTON_API_TOKEN || "")) {
    throw new DeploymentConfigurationError("Set an HTTPS Piston execute URL and a strong PISTON_API_TOKEN.");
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
