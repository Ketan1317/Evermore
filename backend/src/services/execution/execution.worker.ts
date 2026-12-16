import { UnrecoverableError, Worker } from "bullmq";
import { createRedisConnection } from "../../config/redis.js";
import prisma from "../../config/prisma.js";
import { Prisma } from "../../../generated/prisma/client.js";
import { addExecutionJob, closeExecutionQueue, EXECUTION_QUEUE_NAME, type ExecutionJobData } from "./execution.queue.js";
import { judgeSubmission, type JudgeSpec } from "./judge.js";
import { RunnerUnavailableError } from "./judge0.service.js";
import { publisher, CHANNELS } from "../redis/publisher.js";
import { battleService } from "../battle.service.js";

let worker: Worker<ExecutionJobData> | undefined;
let dispatcher: ReturnType<typeof setInterval> | undefined;
let dispatching = false;

async function dispatchPendingSubmissions() {
  if (dispatching) return;
  dispatching = true;
  try {
    const queued = await prisma.submission.findMany({
      where: { status: "QUEUED", judgeSpec: { not: Prisma.AnyNull } },
      select: { id: true },
      take: 50,
      orderBy: { createdAt: "asc" },
    });
    await Promise.all(queued.map(submission => addExecutionJob(submission.id)));
  } finally {
    dispatching = false;
  }
}

async function publishResult(submissionId: string) {
  const submission = await prisma.submission.findUniqueOrThrow({
    where: { id: submissionId },
    select: {
      id: true, userId: true, battleId: true, verdict: true, status: true,
      executionTime: true, passedCount: true, testCount: true, user: { select: { username: true } },
    },
  });
  const { id, user, ...result } = submission;
  try {
    await publisher.publish(CHANNELS.EXECUTION_COMPLETED, JSON.stringify({
      ...result, username: user.username, submissionId: id,
    }));
  } catch {
    console.error("Could not publish submission result", id);
  }
}

export function startExecutionWorker() {
  if (worker) return worker;
  worker = new Worker<ExecutionJobData>(EXECUTION_QUEUE_NAME, async job => {
    const { submissionId } = job.data;
    const submission = await prisma.submission.findUnique({ where: { id: submissionId } });
    if (!submission || submission.status === "FAILED") return;
    if (submission.status === "COMPLETED") {
      if (submission.verdict === "ACCEPTED" && submission.battleId) await battleService.settleAcceptedSubmission(submissionId);
      await publishResult(submissionId);
      return;
    }

    await prisma.submission.update({
      where: { id: submissionId },
      data: { status: "RUNNING", startedAt: submission.startedAt ?? new Date() },
    });
    const spec = submission.judgeSpec as unknown as JudgeSpec | null;
    if (!spec) throw new Error("Submission has no judge specification");

    const result = await judgeSubmission(submission.language, spec, {
      tokens: job.data.judgeTokens,
      saveToken: (index, token) => job.updateData({
        ...job.data,
        judgeTokens: { ...job.data.judgeTokens, [index]: token },
      }),
    }).catch(error => {
      if (error instanceof RunnerUnavailableError && !error.retryable) throw new UnrecoverableError(error.message);
      throw error;
    });
    await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${submission.userId} FOR UPDATE`;
      if (result.verdict === "ACCEPTED" && !submission.battleId) {
        const previousSolve = await tx.submission.findFirst({
          where: { userId: submission.userId, problemId: submission.problemId, verdict: "ACCEPTED", battleId: null },
          select: { id: true },
        });
        if (!previousSolve) {
          await tx.user.update({
            where: { id: submission.userId }, data: { totalSolved: { increment: 1 } },
          });
        }
      }
      await tx.submission.update({
        where: { id: submissionId },
        data: { ...result, status: "COMPLETED", completedAt: new Date() },
      });
    });

    if (result.verdict === "ACCEPTED" && submission.battleId) {
      await battleService.settleAcceptedSubmission(submissionId);
    }
    await publishResult(submissionId);
  }, { connection: createRedisConnection("bullmq-worker", true), concurrency: 4 });

  worker.on("error", error => console.error("Execution worker error", error.name));
  worker.on("failed", (job, error) => {
    if (!job || (!(error instanceof UnrecoverableError) && job.attemptsMade < (job.opts.attempts ?? 1))) return;
    const submissionId = job.data.submissionId;
    void prisma.submission.updateMany({
      where: { id: submissionId, status: { in: ["QUEUED", "RUNNING"] } },
      data: { status: "FAILED", verdict: "INTERNAL_ERROR", completedAt: new Date() },
    }).then(() => publishResult(submissionId)).catch(() => {
      console.error("Could not record execution failure", submissionId);
    });
  });

  const dispatch = () => void dispatchPendingSubmissions().catch(() => console.error("Could not dispatch pending submissions"));
  dispatcher = setInterval(dispatch, 3000);
  dispatch();
  return worker;
}

export async function stopExecutionWorker() {
  clearInterval(dispatcher);
  await worker?.close();
  worker = undefined;
  await closeExecutionQueue();
}
