import { RunnerUnavailableError } from "../services/execution/judge0.service.js";
import type { ErrorRequestHandler } from "express";

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof RunnerUnavailableError) {
    return res.status(503).json({ code: "RUNNER_UNAVAILABLE", message: error.message });
  }
  if (error?.type === "entity.too.large") {
    return res.status(413).json({ message: "The request is too large." });
  }
  if (error?.type === "entity.parse.failed") {
    return res.status(400).json({ message: "Invalid JSON body." });
  }
  console.error("Request failed", res.getHeader("X-Request-Id"), error instanceof Error ? error.name : "Unknown error");
  return res.status(503).json({ message: "The service is temporarily unavailable." });
};
