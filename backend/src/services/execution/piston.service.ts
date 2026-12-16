import type { PistonExecutionResult } from "../../types/execution.js";

export const executionLanguages = {
  javascript: ["javascript", "index.js", "20.11.1"],
  typescript: ["typescript", "index.ts", "5.0.3"],
  python: ["python", "solution.py", "3.10.0"],
  java: ["java", "Main.java", "15.0.2"],
  cpp: ["c++", "solution.cpp", "10.2.0"],
  c: ["c", "solution.c", "10.2.0"],
  go: ["go", "main.go", "1.16.2"],
} as const;

type Language = keyof typeof executionLanguages;

export function isExecutionLanguage(language: unknown): language is Language {
  return typeof language === "string" && Object.hasOwn(executionLanguages, language);
}

interface PistonStage {
  stdout?: string;
  stderr?: string;
  output?: string;
  code?: number | null;
  signal?: string | null;
  status?: string;
  message?: string;
  wall_time?: number;
  memory?: number;
}

interface PistonResponse {
  compile?: PistonStage;
  run?: PistonStage;
}

export class RunnerUnavailableError extends Error {
  constructor(message = "The code runner is unavailable. Try again shortly.") {
    super(message);
  }
}

function runnerUrl() {
  const endpoint = process.env.PISTON_URL ||
    (process.env.NODE_ENV === "production" ? undefined : "http://127.0.0.1:2000/api/v2/execute");
  if (!endpoint) throw new RunnerUnavailableError();
  return endpoint;
}

function runnerHeaders() {
  const token = process.env.PISTON_API_TOKEN;
  const headers = new Headers();
  if (token) headers.set("Authorization", "Bearer " + token);
  return headers;
}

interface InstalledRuntime { language: string; version: string; aliases?: string[] }

export const pistonService = {
  async readiness() {
    try {
      const response = await fetch(new URL("runtimes", runnerUrl()), {
        headers: runnerHeaders(),
        redirect: "error", signal: AbortSignal.timeout(4000),
      });
      if (!response.ok) throw new RunnerUnavailableError();
      const installed = await response.json() as InstalledRuntime[];
      if (!Array.isArray(installed)) throw new RunnerUnavailableError();
      const missing = Object.entries(executionLanguages).filter(([, [runtime, , version]]) =>
        !installed.some(item => item.version === version &&
          (item.language === runtime || item.aliases?.includes(runtime))),
      ).map(([language]) => language);
      return { missing };
    } catch {
      throw new RunnerUnavailableError();
    }
  },

  async execute(
    language: string,
    code: string,
    stdin = "",
    timeoutMs = 3000,
    memoryMb = 256,
    cancel?: AbortSignal,
  ): Promise<PistonExecutionResult> {
    if (!isExecutionLanguage(language)) throw new Error("Unsupported language");
    if (typeof code !== "string" || !code.trim() || code.length > 100_000 ||
        typeof stdin !== "string" || stdin.length > 100_000) {
      throw new Error("Code and input must be under 100,000 characters");
    }
    const [runtime, filename, version] = executionLanguages[language];
    const endpoint = runnerUrl();

    const runTimeout = Math.max(1, Math.min(10_000, Math.floor(timeoutMs)));
    const memoryLimit = Math.max(16, Math.min(512, Math.floor(memoryMb))) * 1024 * 1024;
    const compileTimeout = language === "typescript" ? 20_000 : 10_000;
    let data: PistonResponse;
    try {
      const headers = runnerHeaders();
      headers.set("Content-Type", "application/json");
      const response = await fetch(endpoint, {
        method: "POST",
        redirect: "error",
        headers,
        body: JSON.stringify({
          language: runtime,
          version,
          files: [{ name: filename, content: code }],
          stdin,
          run_timeout: runTimeout,
          run_cpu_time: runTimeout,
          compile_timeout: compileTimeout,
          compile_cpu_time: compileTimeout,
          run_memory_limit: memoryLimit,
          compile_memory_limit: memoryLimit,
        }),
        signal: AbortSignal.any([AbortSignal.timeout(runTimeout + compileTimeout + 3000), ...(cancel ? [cancel] : [])]),
      });
      if (response.status === 400) {
        const { missing } = await this.readiness();
        if (missing.includes(language)) {
          throw new RunnerUnavailableError("The " + language + " runtime is not installed on this runner.");
        }
      }
      if (!response.ok) throw new RunnerUnavailableError();
      data = await response.json() as PistonResponse;
    } catch (error) {
      if (error instanceof RunnerUnavailableError) throw error;
      throw new RunnerUnavailableError();
    }

    const compile = data.compile;
    const run = data.run;
    const failedCompile = compile && (compile.code !== 0 || Boolean(compile.status));
    const stage = failedCompile ? compile : run;
    if (!stage || !("code" in stage)) throw new RunnerUnavailableError();

    // Some runtimes return exit 137 for a cgroup kill and round reported memory down.
    const killed = (stage.status === "RE" && stage.code === 137) || (stage.status === "SG" && stage.signal === "SIGKILL");
    const killedAtMemoryLimit = killed && typeof stage.memory === "number" && stage.memory >= memoryLimit - 8192;

    return {
      stdout: stage.stdout ?? "",
      stderr: stage.stderr ?? "",
      output: stage.output ?? "",
      code: stage.code ?? null,
      compileError: failedCompile ? stage.stderr || stage.output || stage.message || "Compilation failed" : "",
      executionTime: stage.wall_time === undefined ? undefined : Math.round(stage.wall_time),
      memory: stage.memory,
      timedOut: stage.status === "TO",
      memoryLimitExceeded: stage.status === "ML" || killedAtMemoryLimit ||
        (stage.code !== 0 && /out of memory/i.test(stage.message ?? "")),
    };
  },
};
