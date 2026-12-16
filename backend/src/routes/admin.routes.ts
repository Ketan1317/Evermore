import { invalidateCatalog } from "../services/catalog-cache.js";
import { Router } from "express";
import prisma from "../config/prisma.js";
import { authenticate } from "../middlewares/auth.js";
import { rateLimit } from "../middlewares/rateLimit.js";

interface AuthoringCase { input: string; expectedOutput: string; isHidden: boolean }

function validCase(value: unknown): value is AuthoringCase {
  if (!value || typeof value !== "object") return false;
  const c = value as Partial<AuthoringCase>;
  return typeof c.input === "string" && c.input.length <= 100_000 &&
    typeof c.expectedOutput === "string" && c.expectedOutput.length <= 100_000 && typeof c.isHidden === "boolean";
}

const router = Router();
router.use(authenticate, rateLimit("authoring", 30), async (req, res, next) => {
  const user = await prisma.user.findUnique({ where: { id: req.userId! }, select: { role: true } });
  if (user?.role !== "SETTER" && user?.role !== "ADMIN") {
    return res.status(403).json({ message: "Problem setter access is required." });
  }
  next();
});

router.post("/problems", async (req, res) => {
  const { title, slug, externalId, difficulty, description, editorial, testCases, topics = [], tags = [] } = req.body ?? {};
  if (typeof title !== "string" || !title.trim() || title.length > 120 ||
      typeof slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 120 ||
      !Number.isSafeInteger(externalId) || externalId <= 0 || externalId > 2_147_483_647 ||
      (difficulty !== "EASY" && difficulty !== "MEDIUM" && difficulty !== "HARD") ||
      typeof description !== "string" || !description.trim() || description.length > 12000 ||
      (editorial !== undefined && (typeof editorial !== "string" || editorial.length > 12000)) ||
      !Array.isArray(testCases) || testCases.length > 40 || !testCases.every(validCase) ||
      !testCases.some(c => c.isHidden) || !testCases.some(c => !c.isHidden) ||
      !Array.isArray(topics) || !topics.every(topic => typeof topic === "string" && topic.length <= 60) ||
      !Array.isArray(tags) || !tags.every(tag => typeof tag === "string" && tag.length <= 60)) {
    return res.status(400).json({ message: "Provide problem details, a public example and at least one hidden test." });
  }

  try {
    const problem = await prisma.problem.create({
      data: {
        title: title.trim(), slug, externalId, difficulty, description, editorial, topics, tags,
        constraints: [], executionMode: "STDIN_STDOUT",
        testCases: { create: testCases.map((c: AuthoringCase, order: number) => ({ ...c, order })) },
      },
      select: { id: true, title: true },
    });
    await invalidateCatalog();
    return res.status(201).json(problem);
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && error.code === "P2002") {
      return res.status(409).json({ message: "That problem ID or slug already exists." });
    }
    throw error;
  }
});

router.patch("/problems/:id", async (req, res) => {
  const { description, editorial } = req.body ?? {};
  if ((description === undefined && editorial === undefined) ||
      (description !== undefined && (typeof description !== "string" || !description.trim() || description.length > 12000)) ||
      (editorial !== undefined && (typeof editorial !== "string" || editorial.length > 12000))) {
    return res.status(400).json({ message: "Enter a valid description or editorial." });
  }
  const updated = await prisma.problem.updateMany({
    where: { id: String(req.params.id) },
    data: { description, editorial },
  });
  if (updated.count === 1) await invalidateCatalog();
  return updated.count === 1 ? res.status(204).end() : res.status(404).json({ message: "Problem not found" });
});


async function canManageRoles(userId: string) {
  const actor = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  return actor?.role === "ADMIN";
}

router.get("/users", async (req, res) => {
  if (!await canManageRoles(req.userId!)) return res.status(403).json({ message: "Admin access is required." });
  const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 24) : "";
  return res.json(await prisma.user.findMany({
    where: search ? { username: { contains: search, mode: "insensitive" } } : undefined,
    select: { id: true, username: true, role: true },
    orderBy: { username: "asc" }, take: 50,
  }));
});

router.patch("/users/:id/role", async (req, res) => {
  if (!await canManageRoles(req.userId!)) return res.status(403).json({ message: "Admin access is required." });
  const role = req.body?.role;
  if (role !== "USER" && role !== "SETTER") return res.status(400).json({ message: "Choose User or Problem Setter." });
  const updated = await prisma.user.updateMany({ where: { id: String(req.params.id), role: { not: "ADMIN" } }, data: { role } });
  return updated.count ? res.status(204).end() : res.status(404).json({ message: "That account cannot be changed here." });
});

export default router;

