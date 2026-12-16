import { createHash, randomBytes } from "node:crypto";
import prisma from "../config/prisma.js";

export const providers = {
  google: { name: "GOOGLE", authorize: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token", scope: "openid profile email" },
  github: { name: "GITHUB", authorize: "https://github.com/login/oauth/authorize", token: "https://github.com/login/oauth/access_token", scope: "user:email" },
} as const;

export type Provider = keyof typeof providers;
export const oauthOrigin = (process.env.BACKEND_URL || "http://localhost:3000").replace(/\/$/, "");

export function credentials(provider: Provider) {
  const prefix = providers[provider].name;
  const id = process.env[prefix + "_CLIENT_ID"]?.trim();
  const secret = process.env[prefix + "_CLIENT_SECRET"]?.trim();
  return id && secret ? { id, secret } : null;
}

function callbackUrl(provider: Provider) {
  return oauthOrigin + "/api/auth/" + provider + "/callback";
}

export function authorizationUrl(provider: Provider, state: string, verifier: string) {
  const config = credentials(provider);
  if (!config) throw new Error("OAuth provider is unavailable");
  const url = new URL(providers[provider].authorize);
  url.search = new URLSearchParams({
    client_id: config.id, redirect_uri: callbackUrl(provider), response_type: "code",
    scope: providers[provider].scope, state, code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    ...(provider === "google" ? { prompt: "select_account" } : {}),
  }).toString();
  return url.href;
}

async function providerJson<T>(url: string, options: RequestInit = {}) {
  const response = await fetch(url, { ...options, redirect: "error", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("OAuth provider returned " + response.status);
  return await response.json() as T;
}

export async function getProviderIdentity(provider: Provider, code: string, verifier: string) {
  const config = credentials(provider);
  if (!config) throw new Error("OAuth provider is unavailable");
  const { access_token: access } = await providerJson<{ access_token?: string }>(providers[provider].token, {
    method: "POST", headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: config.id, client_secret: config.secret, code,
      code_verifier: verifier, redirect_uri: callbackUrl(provider), grant_type: "authorization_code" }),
  });
  if (!access || typeof access !== "string") throw new Error("OAuth provider returned no access token");
  const headers = { Authorization: "Bearer " + access, Accept: "application/json", "User-Agent": "Evermore" };
  if (provider === "google") {
    const profile = await providerJson<{ sub?: string; email?: string; email_verified?: boolean; name?: string; picture?: string }>(
      "https://openidconnect.googleapis.com/v1/userinfo", { headers },
    );
    if (typeof profile.sub !== "string" || !profile.sub) throw new Error("Google returned no account ID");
    return { id: profile.sub, email: profile.email_verified === true ? profile.email : undefined, name: profile.name, avatarUrl: profile.picture };
  }
  const profile = await providerJson<{ id?: number; login?: string; name?: string; avatar_url?: string }>("https://api.github.com/user", { headers });
  if (!Number.isSafeInteger(profile.id)) throw new Error("GitHub returned no account ID");
  const emails = await providerJson<{ email: string; primary: boolean; verified: boolean }[]>("https://api.github.com/user/emails", { headers });
  return { id: String(profile.id), email: emails.find(email => email.verified === true && email.primary === true)?.email,
    name: profile.name || profile.login, avatarUrl: profile.avatar_url };
}

export class OAuthAccountError extends Error {}

export async function resolveOAuthAccount(provider: Provider, identity: Awaited<ReturnType<typeof getProviderIdentity>>, linkUserId?: string) {
  const key = { provider: providers[provider].name, providerAccountId: identity.id };
  const where = { provider_providerAccountId: key };
  const existing = await prisma.oAuthAccount.findUnique({ where, select: { userId: true } });
  if (existing) {
    if (linkUserId && existing.userId !== linkUserId) throw new OAuthAccountError("provider-in-use");
    return existing.userId;
  }

  const email = typeof identity.email === "string" ? identity.email.trim().toLowerCase() : "";
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new OAuthAccountError("provider-email");
  if (linkUserId) {
    const account = await prisma.oAuthAccount.upsert({ where, create: { ...key, userId: linkUserId }, update: {}, select: { userId: true } });
    if (account.userId !== linkUserId) throw new OAuthAccountError("provider-in-use");
    return account.userId;
  }
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) throw new OAuthAccountError("link-required");
  const base = (identity.name || email.split("@")[0] || "coder").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 15);
  const username = (base || "coder") + "_" + randomBytes(4).toString("hex");
  try {
    const user = await prisma.user.create({ data: { username, email, name: identity.name?.slice(0, 80) || username,
      avatarUrl: identity.avatarUrl?.startsWith("https://") ? identity.avatarUrl : undefined,
      accounts: { create: key },
    }, select: { id: true } });
    return user.id;
  } catch (error) {
    if (!error || typeof error !== "object" || !("code" in error) || error.code !== "P2002") throw error;
    const concurrent = await prisma.oAuthAccount.findUnique({ where, select: { userId: true } });
    if (concurrent) return concurrent.userId;
    if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) throw new OAuthAccountError("link-required");
    throw error;
  }
}
