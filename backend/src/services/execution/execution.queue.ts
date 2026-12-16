import { Queue } from "bullmq";
import { getBullMqConnection } from "../../config/redis.js";

export const EXECUTION_QUEUE_NAME = "code-execution";
export interface ExecutionJobData {
  submissionId: string;
  judgeTokens?: Record<number, string>;
}

let executionQueue: Queue<ExecutionJobData> | undefined;

export function getExecutionQueue() {
  executionQueue ??= new Queue<ExecutionJobData>(EXECUTION_QUEUE_NAME, {
    connection: getBullMqConnection(),
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: "exponential", delay: 1000 },
      removeOnComplete: { age: 3600, count: 1000 },
      removeOnFail: { age: 86400, count: 1000 },
    },
  });
  return executionQueue;
}

export async function addExecutionJob(submissionId: string) {
  await getExecutionQueue().add("execute-submission", { submissionId }, { jobId: submissionId });
}

export async function closeExecutionQueue() {
  await executionQueue?.close();
  executionQueue = undefined;
}
