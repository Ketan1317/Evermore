import "dotenv/config";

import problems from "../data/problems.json";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

const prisma = new PrismaClient({
  adapter,
});

interface ProblemData {
  id: number;
  title: string;
  slug: string;
  difficulty: string;
  topics: string[];
  description: string;
  constraints: string[];

  inputFormat?: string;
  outputFormat?: string;

  examples?: {
    input: string;
    output: string;
    explanation?: string;
  }[];

  hiddenTestCases: {
    input: string;
    expectedOutput: string;
  }[];

  metadata: {
    timeLimit: number;
    memoryLimit: number;
    author?: string;
    tags?: string[];
    expectedApproach?: string;
  };
}

const data = problems as ProblemData[];

/**
 * Generate a unique slug.
 *
 * Example:
 *
 * subarray-sum-equals-k
 * subarray-sum-equals-k-35
 * subarray-sum-equals-k-74
 */
function generateUniqueSlug(
  originalSlug: string,
  externalId: number,
  usedSlugs: Set<string>,
): string {
  if (!usedSlugs.has(originalSlug)) {
    usedSlugs.add(originalSlug);
    return originalSlug;
  }

  const uniqueSlug = `${originalSlug}-${externalId}`;
  usedSlugs.add(uniqueSlug);
  return uniqueSlug;
}

function removeDuplicateIds(data: ProblemData[]): ProblemData[] {
  const seenIds = new Set<number>();

  const uniqueProblems: ProblemData[] = [];

  for (const problem of data) {
    if (seenIds.has(problem.id)) {
      console.warn(
        `⚠️ Duplicate externalId ${problem.id} found. ` +
          `Skipping: ${problem.title}`,
      );

      continue;
    }

    seenIds.add(problem.id);
    uniqueProblems.push(problem);
  }

  return uniqueProblems;
}

async function main() {
  const uniqueProblems = removeDuplicateIds(data);

  console.log(`🌱 Seeding ${uniqueProblems.length} problems...\n`);

  const usedSlugs = new Set<string>();

  for (const problem of uniqueProblems) {
    const slug = generateUniqueSlug(problem.slug, problem.id, usedSlugs);

    await prisma.problem.upsert({
      where: {
        externalId: problem.id,
      },

      update: {
        title: problem.title,

        slug,

        difficulty: problem.difficulty.toUpperCase() as any,

        topics: problem.topics,

        tags: problem.metadata.tags ?? [],

        description: problem.description,

        constraints: problem.constraints,

        inputFormat: problem.inputFormat ?? null,

        outputFormat: problem.outputFormat ?? null,

        examples: problem.examples ?? [],

        expectedApproach: problem.metadata.expectedApproach ?? null,

        author: problem.metadata.author ?? null,

        timeLimitMs: problem.metadata.timeLimit,

        memoryLimitMb: problem.metadata.memoryLimit,

        testCases: {
          deleteMany: {},

          create: problem.hiddenTestCases.map((testCase, index) => ({
            input: testCase.input,

            expectedOutput: testCase.expectedOutput,

            isHidden: true,

            order: index,
          })),
        },
      },

      create: {
        externalId: problem.id,

        title: problem.title,

        slug,

        difficulty: problem.difficulty.toUpperCase() as any,

        topics: problem.topics,

        tags: problem.metadata.tags ?? [],

        description: problem.description,

        constraints: problem.constraints,

        inputFormat: problem.inputFormat ?? null,

        outputFormat: problem.outputFormat ?? null,

        examples: problem.examples ?? [],

        expectedApproach: problem.metadata.expectedApproach ?? null,

        author: problem.metadata.author ?? null,

        timeLimitMs: problem.metadata.timeLimit,

        memoryLimitMb: problem.metadata.memoryLimit,

        testCases: {
          create: problem.hiddenTestCases.map((testCase, index) => ({
            input: testCase.input,

            expectedOutput: testCase.expectedOutput,

            isHidden: true,

            order: index,
          })),
        },
      },
    });

    console.log(`✓ ${problem.id} - ${problem.title} → ${slug}`);
  }

  console.log(`\nSuccessfully seeded ${uniqueProblems.length} problems.`);
}

main()
  .catch((error) => {
    console.error("\nSeed failed:");
    console.error(error);

    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
