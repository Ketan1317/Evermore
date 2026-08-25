import "dotenv/config";

import problems from "../data/problems.json";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not defined");
}

const adapter = new PrismaPg({
  connectionString,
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

  starterCode?: Record<string, string>;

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

async function main() {
  console.log(`🌱 Seeding ${data.length} problems...\n`);

  for (const problem of data) {
    await prisma.problem.upsert({
      /*
       * externalId is unique in our Prisma schema.
       *
       * Therefore:
       * - existing problem -> UPDATE
       * - new problem      -> CREATE
       */
      where: {
        externalId: problem.id,
      },

      /*
       * =========================
       * UPDATE EXISTING PROBLEM
       * =========================
       */
      update: {
        title: problem.title,
        slug: problem.slug,
        difficulty: problem.difficulty.toUpperCase() as any,
        topics: problem.topics,
        tags: problem.metadata.tags ?? [],
        description: problem.description,
        constraints: problem.constraints,
        inputFormat: problem.inputFormat ?? null,
        outputFormat: problem.outputFormat ?? null,
        examples: problem.examples ?? [],

        /*
         * IMPORTANT:
         * Store language -> starter code
         * inside PostgreSQL JSON/JSONB column.
         */
        starterCode: problem.starterCode ?? {},

        expectedApproach: problem.metadata.expectedApproach ?? null,
        author: problem.metadata.author ?? null,
        timeLimitMs: problem.metadata.timeLimit,
        memoryLimitMb: problem.metadata.memoryLimit,

        /*
         * Replace existing hidden test cases
         * with the current JSON test cases.
         */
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

      /*
       * =========================
       * CREATE NEW PROBLEM
       * =========================
       */
      create: {
        externalId: problem.id,
        title: problem.title,
        slug: problem.slug,
        difficulty: problem.difficulty.toUpperCase() as any,
        topics: problem.topics,
        tags: problem.metadata.tags ?? [],
        description: problem.description,
        constraints: problem.constraints,
        inputFormat: problem.inputFormat ?? null,

        outputFormat: problem.outputFormat ?? null,

        examples: problem.examples ?? [],

        /*
         * IMPORTANT:
         * Insert starter code when creating
         * a brand-new problem.
         */
        starterCode: problem.starterCode ?? {},

        expectedApproach: problem.metadata.expectedApproach ?? null,

        author: problem.metadata.author ?? null,

        timeLimitMs: problem.metadata.timeLimit,

        memoryLimitMb: problem.metadata.memoryLimit,

        /*
         * Create hidden test cases.
         */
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

    console.log(`✓ ${problem.id} - ${problem.title}`);
  }

  console.log(`\nSuccessfully seeded ${data.length} problems.`);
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
