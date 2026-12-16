import { setTimeout as sleep } from "node:timers/promises";
import type { ExecutionResult } from "../../types/execution.js";

export const executionLanguages = {
  javascript: { id: 97, name: "JavaScript" },
  typescript: { id: 94, name: "TypeScript" },
  python: { id: 92, name: "Python" },
  java: { id: 91, name: "Java" },
  cpp: { id: 54, name: "C++" },
  c: { id: 50, name: "C" },
  go: { id: 95, name: "Go" },
} as const;

export function isExecutionLanguage(language: unknown): language is keyof typeof executionLanguages {
  return typeof language === "string" && Object.hasOwn(executionLanguages, language);
}

export class RunnerUnavailableError extends Error {
  constructor(message = "The code runner is unavailable. Try again shortly.", readonly retryable = true) {
    super(message);
  }
}

interface SubmissionResult {
  status?: { id: number };
  stdout?: string | null;
  stderr?: string | null;
  compile_output?: string | null;
  message?: string | null;
  time?: string | null;
  memory?: number | null;
  exit_code?: number | null;
  exit_signal?: number | null;
}

interface SavedRun {
  token?: string;
  saveToken: (token: string) => Promise<void>;
}

const resultQuery = "base64_encoded=true&fields=status,stdout,stderr,compile_output,message,time,memory,exit_code,exit_signal";
const rateLimitMessage = "The code runner is busy. Try again shortly.";
const timeoutMessage = "The code runner did not finish in time. Try again shortly.";
const validToken = (token: unknown): token is string =>
  typeof token === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(token);

function runnerConfig() {
  const endpoint = process.env.JUDGE0_API_URL || "https://ce.judge0.com";
  const token = process.env.JUDGE0_AUTH_TOKEN?.trim();
  const url = URL.canParse(endpoint) ? new URL(endpoint) : undefined;
  const testEndpoint = process.env.NODE_ENV === "test" && url?.protocol === "http:" &&
    url.hostname === "127.0.0.1";
  if (!url || (url.protocol !== "https:" && !testEndpoint) || url.origin !== endpoint.replace(/\/$/, "")) {
    throw new RunnerUnavailableError("The code runner is not configured. Contact support.", false);
  }
  const headers = new Headers();
  if (token) headers.set("X-Auth-Token", token);
  return { url, headers };
}

function rateLimitDelay(value: string | null, fallback: number) {
  if (!value) return fallback;
  if (/^\d+(\.\d+)?$/.test(value)) return Number(value) * 1000;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : fallback;
}

async function request<T>(
  config: ReturnType<typeof runnerConfig>, path: string, deadline: number, signal: AbortSignal, body?: object,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    if (signal.aborted) throw new RunnerUnavailableError(timeoutMessage);
    const headers = new Headers(config.headers);
    if (body) headers.set("Content-Type", "application/json");
    let response: Response | undefined;
    try {
      response = await fetch(new URL(path, config.url), {
        method: body ? "POST" : "GET",
        headers,
        redirect: "error",
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
      });
      if (response.ok) return await response.json() as T;
    } catch {
      // A lost POST response may already have created a submission.
      if (body) throw new RunnerUnavailableError(undefined, false);
    }

    const rateLimited = response?.status === 429;
    if (response && !response.ok) void response.body?.cancel().catch(() => undefined);
    if (!rateLimited && response && response.status < 500 && response.status !== 408) {
      throw new RunnerUnavailableError("The code runner rejected the request. Contact support if this continues.", false);
    }
    if (body && !rateLimited) throw new RunnerUnavailableError(undefined, false);
    const backoff = 500 * 2 ** attempt;
    const delay = rateLimited ? rateLimitDelay(response?.headers.get("Retry-After") ?? null, backoff) : backoff;
    if (attempt >= 2 || Date.now() + delay >= deadline) {
      throw new RunnerUnavailableError(rateLimited ? rateLimitMessage : undefined, !rateLimited);
    }
    await sleep(delay, undefined, { signal }).catch(() => {
      throw new RunnerUnavailableError(rateLimited ? rateLimitMessage : timeoutMessage, !rateLimited);
    });
  }
}

function decode(value: string | null | undefined) {
  return typeof value === "string" ? Buffer.from(value, "base64").toString("utf8") : "";
}

export const judge0Service = {
  async readiness() {
    const runtimes = await request<{ id: number; name: string }[]>(
      runnerConfig(), "/languages", Date.now() + 4000, AbortSignal.timeout(4000),
    );
    if (!Array.isArray(runtimes)) throw new RunnerUnavailableError();
    const missing = Object.entries(executionLanguages).filter(([, language]) =>
      !runtimes.some(runtime => runtime?.id === language.id && runtime.name?.startsWith(language.name + " (")),
    ).map(([language]) => language);
    return { missing };
  },

  async execute(
    language: string, code: string, stdin = "", timeoutMs = 3000, memoryMb = 256,
    cancel?: AbortSignal, savedRun?: SavedRun,
  ): Promise<ExecutionResult> {
    if (!isExecutionLanguage(language)) throw new Error("Unsupported language");
    if (!code.trim() || code.length > 100_000 || stdin.length > 100_000) {
      throw new Error("Code and input must be under 100,000 characters");
    }

    const config = runnerConfig();
    const deadline = Date.now() + 30_000;
    const timeout = AbortSignal.timeout(30_000);
    const signal = cancel ? AbortSignal.any([cancel, timeout]) : timeout;
    const cpuSeconds = Math.max(0.1, Math.min(10, timeoutMs / 1000));
    const memoryKb = Math.max(16, Math.min(512, Math.floor(memoryMb))) * 1024;
    let token = savedRun?.token;
    if (!token) {
      const submission = await request<{ token?: string }>(
        config, "/submissions?base64_encoded=true&wait=false", deadline, signal, {
          language_id: executionLanguages[language].id,
          source_code: Buffer.from(code).toString("base64"),
          stdin: Buffer.from(stdin).toString("base64"),
          cpu_time_limit: cpuSeconds,
          wall_time_limit: Math.max(3, cpuSeconds * 2 + 1),
          memory_limit: memoryKb,
          enable_network: false,
        },
      );
      if (!validToken(submission?.token)) throw new RunnerUnavailableError(undefined, false);
      token = submission.token;
      if (savedRun) {
        await savedRun.saveToken(token).catch(() => { throw new RunnerUnavailableError(undefined, false); });
      }
    }
    if (!validToken(token)) throw new RunnerUnavailableError(undefined, false);

    const path = "/submissions/" + token + "?" + resultQuery;
    for (let pause = 500; ; pause = Math.min(pause * 2, 2000)) {
      await sleep(pause, undefined, { signal }).catch(() => { throw new RunnerUnavailableError(timeoutMessage); });
      const result = await request<SubmissionResult>(config, path, deadline, signal);
      const status = result?.status?.id;
      if (status === 1 || status === 2) continue;
      if (!Number.isInteger(status) || status === undefined || status < 3 || status > 14 || status === 13) {
        throw new RunnerUnavailableError(undefined, false);
      }
      const seconds = result.time == null ? NaN : Number(result.time);
      const memory = typeof result.memory === "number" && Number.isFinite(result.memory) ? result.memory : undefined;
      const message = decode(result.message);
      return {
        stdout: decode(result.stdout),
        stderr: decode(result.stderr) || (status >= 7 ? message : ""),
        code: status === 3 ? 0 : result.exit_code || 1,
        compileError: status === 6 ? decode(result.compile_output) || "Compilation failed." : "",
        executionTime: Number.isFinite(seconds) ? Math.round(seconds * 1000) : undefined,
        memory: memory === undefined ? undefined : memory * 1024,
        timedOut: status === 5,
        wrongAnswer: status === 4,
        memoryLimitExceeded: status >= 7 &&
          (/out of memory|memory limit exceeded/i.test(message) ||
            (result.exit_signal === 9 && memory !== undefined && memory >= memoryKb)),
      };
    }
  },
};
