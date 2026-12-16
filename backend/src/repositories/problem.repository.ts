import type { Prisma } from "../../generated/prisma/client.js";
import prisma from "../config/prisma.js";

export interface ProblemQueryFilter {
  difficulty?: "EASY" | "MEDIUM" | "HARD";
  topic?: string;
  tag?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}

export class ProblemRepository {
  async findById(id: string) {
    return prisma.problem.findUnique({
      where: { id },
      include: {
        testCases: {
          orderBy: { order: "asc" },
        },
      },
    });
  }

  async findPublicById(id: string) {
    return prisma.problem.findUnique({
      where: { id },
      include: { testCases: { where: { isHidden: false }, orderBy: { order: "asc" } } },
    });
  }

  async findBySlug(slug: string) {
    return prisma.problem.findUnique({
      where: { slug },
      include: {
        testCases: {
          orderBy: { order: "asc" },
        },
      },
    });
  }

  async findByExternalId(externalId: number) {
    return prisma.problem.findUnique({
      where: { externalId },
      include: {
        testCases: {
          orderBy: { order: "asc" },
        },
      },
    });
  }

  async list(filter: ProblemQueryFilter) {
    const page = Math.max(filter.page || 1, 1);
    const pageSize = Math.min(filter.pageSize || 50, 100);
    const skip = (page - 1) * pageSize;

    const where: Prisma.ProblemWhereInput = {};
    if (filter.difficulty) {
      where.difficulty = filter.difficulty;
    }
    if (filter.topic) {
      where.topics = { has: filter.topic };
    }
    if (filter.tag) where.tags = { has: filter.tag };
    if (filter.search) {
      where.title = { contains: filter.search, mode: "insensitive" };
    }

    const [problems, total] = await Promise.all([
      prisma.problem.findMany({
        where,
        select: {
          id: true,
          externalId: true,
          title: true,
          slug: true,
          difficulty: true,
          topics: true,
          tags: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: { externalId: "asc" },
        skip,
        take: pageSize,
      }),
      prisma.problem.count({ where }),
    ]);

    return { problems, total, page, pageSize };
  }

  async getRandomProblem() {
    const criteria = { testCases: { some: { isHidden: true } } };
    const count = await prisma.problem.count({ where: criteria });
    if (count === 0) return null;
    const skip = Math.floor(Math.random() * count);
    return prisma.problem.findFirst({
      where: criteria,
      orderBy: { externalId: "asc" },
      skip,
      include: {
        testCases: {
          orderBy: { order: "asc" },
        },
      },
    });
  }

  async getTestCases(problemId: string, includeHidden = false) {
    return prisma.testCase.findMany({
      where: {
        problemId,
        ...(includeHidden ? {} : { isHidden: false }),
      },
      orderBy: { order: "asc" },
    });
  }
}

export const problemRepository = new ProblemRepository();
