import { randomBytes } from "node:crypto";
import express, { type Response } from "express";
import prisma from "../config/prisma.js";
import { getBullMqConnection } from "../config/redis.js";
import { rateLimit } from "../middlewares/rateLimit.js";
import { authenticate } from "../middlewares/auth.js";
import { authenticateSession, createSession } from "../services/session.service.js";
import { authorizationUrl, credentials, getProviderIdentity, OAuthAccountError, OAuthProviderError, resolveOAuthAccount, type Provider } from "../services/oauth.service.js";
import { cookieOptions, getSessionUser, logoutController, manualLoginController, manualRegisterController,
  refreshTokenController, setSessionCookies } from "../controllers/auth.js";

const router = express.Router();
const frontendOrigin = process.env.FRONTEND_URL;
const providers = ["google", "github"] as const;
const stateTtl = 600;

interface OAuthAttempt {
  verifier: string;
  redirect: string;
  mode?: "signin" | "signup";
  link?: { userId: string; sessionId: string };
}

function returnPath(value: unknown) {
  if (typeof value !== "string" || value.length > 1500 || !value.startsWith("/") ||
      /^\/[/\\]/.test(value) || /[\\\u0000-\u0020]/.test(value)) return "/practice";
  const url = new URL(value, frontendOrigin);
  return url.origin === frontendOrigin ? url.pathname + url.search + url.hash : "/practice";
}

function forward(res: Response, path: string, params: Record<string, string>) {
  const destination = new URL(path, frontendOrigin);
  for (const [key, value] of Object.entries(params)) destination.searchParams.set(key, value);
  return res.redirect(303, destination.href);
}

async function startOAuth(provider: Provider, attempt: Omit<OAuthAttempt, "verifier">, res: Response) {
  const state = randomBytes(32).toString("hex");
  const verifier = randomBytes(48).toString("base64url");
  const url = authorizationUrl(provider, state, verifier);
  await getBullMqConnection().set("oauth:" + provider + ":" + state, JSON.stringify({ ...attempt, verifier }), "EX", stateTtl);
  res.cookie("oauth_" + provider, state, { ...cookieOptions, maxAge: stateTtl * 1000, path: "/api/auth/" + provider + "/callback" });
  res.set("Cache-Control", "no-store");
  return url;
}

router.get("/session", async (req, res) => {
  res.set("Cache-Control", "no-store");
  return res.json({
    user: await getSessionUser(req.cookies?.accessToken),
    canRefresh: typeof req.cookies?.refreshToken === "string",
    providers: providers.filter(provider => credentials(provider)),
  });
});

router.get("/connections", authenticate, async (req, res) => {
  res.set("Cache-Control", "no-store");
  const accounts = await prisma.oAuthAccount.findMany({ where: { userId: req.userId! }, distinct: ["provider"], select: { provider: true } });
  return res.json(accounts.map(account => account.provider.toLowerCase()));
});

for (const provider of providers) {
  const callback = "/" + provider + "/callback";
  const cookie = "oauth_" + provider;
  router.get("/" + provider, rateLimit("oauth-start", 15), async (req, res) => {
    const redirect = returnPath(req.query.redirect);
    const mode = req.query.mode === "signup" ? "signup" : "signin";
    res.set("Cache-Control", "no-store");
    if (!credentials(provider)) return forward(res, "/" + mode, { error: "oauth-unavailable", redirect });
    try {
      return res.redirect(await startOAuth(provider, { redirect, mode }, res));
    } catch (error) {
      console.error("OAuth start failed", provider, error instanceof Error ? error.name : "Unknown error");
      return forward(res, "/" + mode, { error: "oauth", redirect });
    }
  });
  router.post("/" + provider + "/link", authenticate, rateLimit("oauth-link", 10), async (req, res) => {
    if (!credentials(provider)) return res.status(503).json({ message: "This sign-in provider is unavailable." });
    const token = req.cookies?.accessToken;
    if (typeof token !== "string") return res.status(401).json({ message: "Sign in again to connect an account." });
    const { userId, sessionId } = await authenticateSession(token);
    if (userId !== req.userId) return res.status(403).json({ message: "Connect an account from your own session." });
    return res.json({ url: await startOAuth(provider, { redirect: "/profile", link: { userId, sessionId } }, res) });
  });
  router.get(callback, rateLimit("oauth-callback", 30), async (req, res) => {
    const { state, code, error } = req.query;
    res.set("Cache-Control", "no-store");
    if (!credentials(provider) || typeof state !== "string" || !/^[a-f0-9]{64}$/.test(state) || req.cookies?.[cookie] !== state) {
      return forward(res, "/signin", { error: "oauth-expired" });
    }
    res.clearCookie(cookie, { ...cookieOptions, path: "/api/auth" + callback });
    let attempt: OAuthAttempt | undefined;
    const fail = (reason: string) => forward(res, attempt?.link ? "/profile" : attempt?.mode === "signup" ? "/signup" : "/signin",
      { error: reason, redirect: attempt?.redirect ?? "/practice" });
    try {
      const stored = await getBullMqConnection().getdel("oauth:" + provider + ":" + state);
      if (!stored) return fail("oauth-expired");
      attempt = JSON.parse(stored) as OAuthAttempt;
      if (error === "access_denied") return fail("oauth-cancelled");
      if (typeof code !== "string" || !code || code.length > 4096) return fail("oauth");
      if (attempt.link) {
        const token = req.cookies?.accessToken;
        const session = typeof token === "string" ? await authenticateSession(token).catch(() => null) : null;
        if (session?.sessionId !== attempt.link.sessionId || session?.userId !== attempt.link.userId) return fail("oauth-expired");
      }
      const identity = await getProviderIdentity(provider, code, attempt.verifier);
      const userId = await resolveOAuthAccount(provider, identity, attempt.link?.userId);
      if (attempt.link) return forward(res, "/profile", { connected: provider });
      setSessionCookies(res, await createSession(userId));
      return forward(res, "/oauth/success", { redirect: attempt.redirect, mode: attempt.mode ?? "signin" });
    } catch (error) {
      if (error instanceof OAuthAccountError) return fail(error.message);
      if (error instanceof OAuthProviderError) {
        console.error("OAuth provider request failed", provider, error.step, error.status ?? "no usable response");
      } else {
        console.error("OAuth callback failed", provider, error instanceof Error ? error.name : "Unknown error");
      }
      return fail("oauth");
    }
  });
}

router.post("/register", rateLimit("register", 6), manualRegisterController);
router.post("/login", rateLimit("login", 10), manualLoginController);
router.post("/refresh", rateLimit("refresh", 30), refreshTokenController);
router.post("/logout", logoutController);
export default router;
