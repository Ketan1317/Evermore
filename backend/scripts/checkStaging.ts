import assert from "node:assert/strict";

const input = process.env.EVERMORE_STAGE_API_URL;
if (!input) throw new Error("Set EVERMORE_STAGE_API_URL to the staging API URL.");
const base = new URL(input);
const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname);
if (base.protocol !== "https:" && !(loopback && base.protocol === "http:")) throw new Error("Use an HTTPS staging URL.");
if (base.username || base.password) throw new Error("Use an API URL without credentials.");

async function request(path: string) {
  try {
    return await fetch(new URL(path, base), { redirect: "manual", signal: AbortSignal.timeout(5000) });
  } catch (error) {
    throw new Error("Could not reach " + path + " at " + base.origin, { cause: error });
  }
}

async function main() {
  const expected = (process.env.EVERMORE_EXPECT_OAUTH ?? "").split(",").map(value => value.trim()).filter(Boolean);
  assert.ok(expected.every(name => name === "google" || name === "github"), "Expected OAuth providers must be google or github");
  for (const path of ["/health", "/ready", "/ready/runner"]) {
    const response = await request(path);
    if (path === "/ready/runner" && !response.ok) {
      const status = await response.json().catch(() => null) as { missing?: string[]; message?: string } | null;
      if (status?.missing?.length) throw new Error("Missing runner runtimes: " + status.missing.join(", "));
      if (status?.message) throw new Error(status.message);
    }
    assert.equal(response.status, 200, path + " is not ready");
    console.log(path + " passed");
  }
  const response = await request("/api/auth/session");
  assert.equal(response.status, 200, "Guest session check failed");
  const session = await response.json() as { user: unknown; providers: string[] };
  assert.equal(session.user, null);
  assert.ok(expected.every(provider => session.providers.includes(provider)), "An expected OAuth provider is unconfigured");
  assert.equal((await request("/api/user/me")).status, 401);
  for (const provider of expected) {
    const start = await request("/api/auth/" + provider);
    assert.equal(start.status, 302);
    const destination = new URL(start.headers.get("location") ?? "");
    assert.equal(destination.origin, provider === "google" ? "https://accounts.google.com" : "https://github.com");
    assert.ok(destination.searchParams.get("state"), "Missing OAuth state");
    const callback = new URL(destination.searchParams.get("redirect_uri") ?? "");
    assert.equal(callback.origin, base.origin);
    assert.equal(callback.pathname, "/api/auth/" + provider + "/callback");
    console.log(provider + " authorization redirect passed");
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "Staging check failed");
  process.exitCode = 1;
});

