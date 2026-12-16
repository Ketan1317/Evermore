import "dotenv/config";
import assert from "node:assert/strict";
import { executionLanguages, judge0Service } from "../src/services/execution/judge0.service.js";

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
  const status = await judge0Service.readiness();
  assert.equal(status.missing.length, 0, "Missing runtimes: " + status.missing.join(", "));
  const failures: string[] = [];
  for (const language of Object.keys(samples) as (keyof typeof samples)[]) {
    try {
      const result = await judge0Service.execute(language, samples[language]);
      const failure = result.timedOut ? "Time limit exceeded" : result.memoryLimitExceeded ? "Memory limit exceeded" : "Process failed";
      assert.equal(result.code, 0, result.compileError || result.stderr || failure);
      assert.equal(result.stdout.trim(), "evermore-ok");
      assert.ok(result.executionTime !== undefined && result.memory !== undefined, "Missing execution metrics");
      console.log(language + ": OK");
    } catch (error) {
      failures.push(language);
      console.error(language + ":", error instanceof Error ? error.message : "Run failed");
    }
  }
  if (failures.length) {
    process.exitCode = 1;
    return;
  }
  const invalid = await judge0Service.execute("cpp", "int main( {");
  assert.ok(invalid.compileError, "Expected a compiler diagnostic");
  const delayed = await judge0Service.execute("python", "while True: pass", "", 1000);
  assert.ok(delayed.timedOut, "Expected a time-limit verdict");
  console.log("Compilation and time-limit verdicts: OK");
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "Could not check runner");
  process.exitCode = 1;
});

