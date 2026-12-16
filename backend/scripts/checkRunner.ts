import "dotenv/config";
import assert from "node:assert/strict";
import { executionLanguages, pistonService } from "../src/services/execution/piston.service.js";

const samples = {
  javascript: "console.log('evermore-ok')",
  typescript: "const message: string = 'evermore-ok'; console.log(message)",
  python: "print('evermore-ok')",
  java: 'public class Main { public static void main(String[] args) { System.out.println("evermore-ok"); } }',
  cpp: '#include <iostream>\nint main() { std::cout << "evermore-ok\\n"; }',
  c: '#include <stdio.h>\nint main(void) { puts("evermore-ok"); }',
  go: 'package main\nimport "fmt"\nfunc main() { fmt.Println("evermore-ok") }',
} satisfies Record<keyof typeof executionLanguages, string>;

async function main() {
  const status = await pistonService.readiness();
  if (status.missing.length) console.error("Missing runtimes:", status.missing.join(", "));
  const failures: string[] = [];
  for (const language of Object.keys(samples) as (keyof typeof samples)[]) {
    try {
      const result = await pistonService.execute(language, samples[language], "", 10_000);
      const failure = result.timedOut ? "Time limit exceeded" : result.memoryLimitExceeded ? "Memory limit exceeded" : "Process failed";
      assert.equal(result.code, 0, result.compileError || result.stderr || failure);
      assert.equal(result.stdout.trim(), "evermore-ok");
      console.log(language + ": OK");
    } catch (error) {
      failures.push(language);
      console.error(language + ":", error instanceof Error ? error.message : "Run failed");
    }
  }
  if (!failures.includes("java")) {
    const delayed = "public class Main { public static void main(String[] args) throws Exception { Thread.sleep(12000); } }";
    const result = await pistonService.execute("java", delayed, "", 8000);
    if (result.timedOut) console.log("java timeout verdict: OK");
    else {
      failures.push("java timeout");
      console.error("java timeout verdict: expected a timeout");
    }
  }
  if (!failures.includes("python")) {
    const allocated = await pistonService.execute("python", "data = bytearray(32 * 1024 * 1024)", "", 5000, 16);
    const explicitExit = await pistonService.execute("python", "raise SystemExit(137)", "", 5000, 16);
    if (allocated.memoryLimitExceeded && !explicitExit.memoryLimitExceeded && explicitExit.code === 137) {
      console.log("python memory verdict: OK");
    } else {
      failures.push("python memory");
      console.error("python memory verdict: could not distinguish the memory cap from an ordinary exit");
    }
  }
  if (failures.length) process.exitCode = 1;
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "Could not check runner");
  process.exitCode = 1;
});

