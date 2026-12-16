import type { Request, Response } from "express";
import { ApiError, GoogleGenAI } from "@google/genai";
import prisma from "../config/prisma.js";
import { roomService } from "../services/room.service.js";
import { problemRepository } from "../repositories/problem.repository.js";

type Turn = { role: "user" | "assistant"; content: string };

function isTurn(value: unknown): value is Turn {
  if (!value || typeof value !== "object" || !("role" in value) || !("content" in value)) return false;
  return (value.role === "user" || value.role === "assistant") &&
    typeof value.content === "string" && value.content.length <= 4000;
}

export async function getAIAssistance(req: Request, res: Response) {
  const { message, code = "", language = "", history = [] } = req.body ?? {};
  if (typeof message !== "string" || !message.trim() || message.length > 4000 ||
      typeof code !== "string" || code.length > 24_000 ||
      typeof language !== "string" || language.length > 32 ||
      !Array.isArray(history) || history.length > 8 || !history.every(isTurn)) {
    return res.status(400).json({ message: "Shorten your prompt, code or conversation before trying again." });
  }
  const userId = req.userId!;
  const inBattle = () => prisma.battle.findFirst({
    where: { status: { in: ["READY", "RUNNING"] }, participants: { some: { userId } } },
    select: { id: true },
  });
  if (await inBattle()) return res.status(403).json({ message: "AI assistance is unavailable during a 1v1 match." });

  const roomId = req.params.roomId;
  let problemId = req.params.problemId;
  if (typeof roomId === "string") {
    const room = await roomService.getRoom(roomId, userId).catch(error => {
      if (error instanceof Error && error.message === "Workspace not found") return null;
      throw error;
    });
    if (!room || room.type !== "COLLABORATIVE") return res.status(404).json({ message: "Workspace not found." });
    problemId = room.problemId ?? undefined;
  }
  const problem = typeof problemId === "string" ? await problemRepository.findPublicById(problemId) : null;
  if (!roomId && !problem) return res.status(404).json({ message: "Problem not found." });

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return res.status(503).json({ message: "The coding assistant is unavailable on this server." });

  try {
    const google = new GoogleGenAI({ apiKey });
    const prompt = [message, problem?.description.slice(0, 6000), language && "Language: " + language, code && "Editor contents:\n" + code].filter(Boolean).join("\n\n");
    const answer = await google.models.generateContent({
      model: process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite",
      contents: [
        ...history.map((turn: Turn) => ({ role: turn.role === "assistant" ? "model" : "user", parts: [{ text: turn.content }] })),
        { role: "user", parts: [{ text: prompt }] },
      ],
      config: {
        systemInstruction: "Give concise hints and help debug the user's approach. Guide them toward a solution they can write themselves.",
        maxOutputTokens: 2048,
        abortSignal: AbortSignal.timeout(20_000),
      },
    });
    if (!answer.text?.trim()) return res.status(502).json({ message: "The assistant could not answer this prompt. Try rephrasing it." });
    if (await inBattle()) return res.status(403).json({ message: "AI assistance is unavailable during a 1v1 match." });
    return res.json({ reply: answer.text.trim().slice(0, 4000), provider: "Gemini" });
  } catch (error) {
    const status = error instanceof ApiError ? error.status : undefined;
    console.error("Assistant provider request failed", res.getHeader("X-Request-Id"), status ?? (error instanceof Error ? error.name : "Unknown error"));
    if (status === 429) return res.status(503).json({ message: "The assistant has reached its usage limit. Try again later." });
    if (status === 401 || status === 403 || status === 404) {
      return res.status(503).json({ message: "The assistant is unavailable because its provider configuration needs attention." });
    }
    return res.status(502).json({ message: "The assistant did not respond. Try again shortly." });
  }
}

