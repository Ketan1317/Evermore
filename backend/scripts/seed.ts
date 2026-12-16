import "dotenv/config";
import problems from "../data/problems.json" with { type: "json" };
import prisma, { disconnectPostgres } from "../src/config/prisma.js";

async function main() {
  const ids = new Set<number>();
  const slugs = new Set<string>();
  for (const problem of problems) {
    if (ids.has(problem.id) || slugs.has(problem.slug) ||
        !problem.testCases.some(testCase => testCase.isHidden) ||
        !problem.testCases.some(testCase => !testCase.isHidden)) {
      throw new Error("Invalid or duplicate fixture: " + problem.slug);
    }
    ids.add(problem.id);
    slugs.add(problem.slug);
  }

  let added = 0;
  for (const problem of problems) {
    const existing = await prisma.problem.findFirst({
      where: { OR: [{ externalId: problem.id }, { slug: problem.slug }] }, select: { id: true },
    });
    if (existing) continue;
    const difficulty = problem.difficulty === "Easy" ? "EASY" : problem.difficulty === "Hard" ? "HARD" : "MEDIUM";
    await prisma.problem.create({
      data: {
        externalId: problem.id, slug: problem.slug, title: problem.title, difficulty,
        description: problem.description, constraints: problem.constraints, topics: problem.topics,
        inputFormat: problem.inputFormat, outputFormat: problem.outputFormat, examples: problem.examples,
        starterCode: problem.starterCode, executionMode: "STDIN_STDOUT",
        tags: problem.metadata.tags ?? [], author: problem.metadata.author,
        expectedApproach: problem.metadata.expectedApproach,
        timeLimitMs: problem.metadata.timeLimit, memoryLimitMb: problem.metadata.memoryLimit,
        testCases: { create: problem.testCases.map(({ input, expectedOutput, isHidden }, order) =>
          ({ input, expectedOutput, isHidden, order })) },
      },
    });
    added++;
  }
  console.log("Imported", added, "new problems. Existing problems were preserved.");
}

main().catch(error => {
  console.error("Catalog import failed", error instanceof Error ? error.name : "Unknown error");
  process.exitCode = 1;
}).finally(disconnectPostgres);
