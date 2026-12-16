import { Router } from "express";
import { authenticate } from "../middlewares/auth.js";
import { userRepository } from "../repositories/user.repository.js";

const router = Router();
router.use(authenticate);

router.get("/me", async (req, res) => {
  const account = await userRepository.findById(req.userId!);
  if (!account) return res.status(404).json({ message: "Account not found" });
  const { passwordHash: _hash, ...user } = account;
  return res.json(user);
});

router.patch("/me", async (req, res) => {
  const { name, avatarUrl } = req.body ?? {};
  if (typeof name !== "string" || !name.trim() || name.length > 80 ||
      (avatarUrl !== undefined && (typeof avatarUrl !== "string" || avatarUrl.length > 500 ||
       (avatarUrl !== "" && !URL.canParse(avatarUrl))))) {
    return res.status(400).json({ message: "Enter a display name and a valid avatar URL." });
  }
  if (avatarUrl && new URL(avatarUrl).protocol !== "https:") {
    return res.status(400).json({ message: "The avatar URL must use HTTPS." });
  }
  const { passwordHash: _hash, ...user } = await userRepository.updateProfile(req.userId!, {
    name: name.trim(), ...(avatarUrl !== undefined ? { avatarUrl: avatarUrl || null } : {}),
  });
  return res.json(user);
});

export default router;
