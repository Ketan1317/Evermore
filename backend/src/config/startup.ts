import { DeploymentConfigurationError } from "./production.js";
import { judge0Service, RunnerUnavailableError } from "../services/execution/judge0.service.js";

const advice = {
  Configuration: "Check the required environment variables.",
  PostgreSQL: "Could not connect. Check the Aiven network allowlist, runtime database URL, and CA file.",
  MongoDB: "Could not connect. Check the Atlas network allowlist, database user, and SRV URL.",
  Redis: "Could not connect. Check the Upstash TLS TCP endpoint and credentials.",
  Judge0: "Could not check available languages. Check HTTPS reachability from the service.",
  WebSockets: "Could not initialize Socket.IO. Check Redis pub/sub access.",
  "Execution worker": "Could not start BullMQ. Check Redis connectivity and command permissions.",
  HTTP: "Could not bind the HTTP server. Check HOST and PORT.",
} as const;

const knownErrors: Readonly<Record<string, string>> = {
  P1000: "PostgreSQL rejected authentication. Check the database username and password.",
  "28P01": "PostgreSQL rejected authentication. Check the database username and password.",
  P1001: "The PostgreSQL endpoint is unreachable. Check the host, port, and network allowlist.",
  P1002: "The PostgreSQL connection timed out.",
  P1003: "The configured PostgreSQL database does not exist.",
  P1010: "The PostgreSQL role is missing database permissions.",
  P1011: "PostgreSQL TLS negotiation failed. Check the Aiven CA and hostname.",
  ENOTFOUND: "DNS could not resolve the configured host.",
  EAI_AGAIN: "DNS lookup timed out or temporarily failed.",
  ECONNREFUSED: "The configured endpoint refused the connection.",
  ETIMEDOUT: "The connection timed out. Check network access and the service allowlist.",
  CERT_HAS_EXPIRED: "TLS verification failed because a certificate expired.",
  ERR_TLS_CERT_ALTNAME_INVALID: "TLS verification failed because the certificate does not match the configured hostname.",
  SELF_SIGNED_CERT_IN_CHAIN: "TLS verification failed. Check the configured CA certificate.",
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: "TLS verification failed. Check the configured CA certificate.",
  UNABLE_TO_GET_ISSUER_CERT_LOCALLY: "TLS verification failed. Check the configured CA certificate.",
  EADDRINUSE: "The configured port is already in use.",
  EACCES: "The operating system denied access to the configured port or file.",
};

type DriverError = Error & {
  code?: unknown;
  originalCode?: unknown;
  meta?: { driverAdapterError?: { cause?: DriverError } };
  cause?: DriverError;
};

function describeFailure(step: keyof typeof advice, error: unknown) {
  if (error instanceof DeploymentConfigurationError) return error.message;
  if (step === "Judge0" && error instanceof RunnerUnavailableError) return error.message;
  if (error instanceof Error) {
    const source = error as DriverError;
    // Driver messages may include connection details. Only emit text defined here.
    for (const cause of [source, source.cause, source.meta?.driverAdapterError?.cause]) {
      const code = cause?.originalCode ?? cause?.code;
      if (typeof code === "string" && Object.hasOwn(knownErrors, code)) return knownErrors[code];
      if (step === "Redis" && /\b(?:NOAUTH|WRONGPASS|NOPERM)\b/.test(cause?.message ?? "")) {
        return "Redis rejected authentication or a required command. Check the Upstash TCP credentials and permissions.";
      }
    }
    if (error.name === "AbortError" || error.name === "TimeoutError") {
      return "Startup timed out. " + advice[step];
    }
  }
  return advice[step];
}

export async function startupStep(step: keyof typeof advice, initialize: () => unknown, required = true) {
  console.info(`[startup] ${step}: checking`);
  try {
    await initialize();
    console.info(`[startup] ${step}: ready`);
  } catch (error) {
    const message = `${step}: ${describeFailure(step, error)}`;
    if (required) throw new DeploymentConfigurationError(message);
    console.warn(`[startup] ${message}`);
  }
}

export function checkJudge0Startup() {
  return startupStep("Judge0", async () => {
    const { missing } = await judge0Service.readiness();
    if (missing.length) throw new DeploymentConfigurationError("Missing languages: " + missing.join(", "));
  }, false);
}

export function startupFailure(service: string, error: unknown) {
  const message = error instanceof DeploymentConfigurationError ? error.message : "Unexpected initialization failure.";
  console.error(`[startup] ${service} failed: ${message}`);
  process.exit(1);
}
