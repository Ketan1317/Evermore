import prisma from "../config/prisma.js";

export class SubmissionRepository {
  async findById(id: string, userId: string) {
    return prisma.submission.findFirst({
      where: { id, userId },
      omit: { stdout: true, stderr: true, compileError: true, judgeSpec: true, requestKey: true },
      include: {
        problem: {
          select: {
            id: true,
            title: true,
            difficulty: true,
          },
        },
        user: {
          select: {
            id: true,
            username: true,
            avatarUrl: true,
          },
        },
      },
    });
  }

  async getByUser(userId: string, limit = 50, problemId?: string) {
    return prisma.submission.findMany({
      where: { userId, ...(problemId ? { problemId, battleId: null } : {}) },
      omit: { stdout: true, stderr: true, compileError: true, judgeSpec: true, requestKey: true },
      include: {
        problem: {
          select: {
            id: true,
            title: true,
            difficulty: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
  }

}

export const submissionRepository = new SubmissionRepository();
