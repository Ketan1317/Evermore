import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import * as Y from "yjs";
import { io, type Socket } from "socket.io-client";
import { test } from "node:test";
import { compareOutputs } from "../src/services/execution/judge.js";
import { executionLanguages } from "../src/services/execution/piston.service.js";

test("output comparison distinguishes an empty expected answer from a nonempty answer", () => {
  assert.equal(compareOutputs("different", ""), false);
  assert.equal(compareOutputs("\r\n", ""), true);
  assert.equal(compareOutputs("[1, 2]", "[1,2]"), true);
  assert.equal(compareOutputs('"a b"', '"a  b"'), false);
});

const integration = process.env.EVERMORE_INTEGRATION === "1";
const origin = "http://localhost:5173";

class Client {
  private cookies = new Map<string, string>();
  constructor(private base: string) {}

  accessToken() {
    return this.cookies.get("accessToken");
  }

  async request<T = unknown>(path: string, expected: number, body?: object, method = body ? "POST" : "GET", headers?: Record<string, string>) {
    const response = await fetch(this.base + path, {
      method,
      headers: { Origin: origin, Cookie: Array.from(this.cookies, ([key, value]) => key + "=" + value).join("; "),
        ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(path.startsWith("/api/ai/") ? 25_000 : 8000),
    });
    for (const line of response.headers.getSetCookie()) {
      const header = line.split(";")[0]!;
      const separator = header.indexOf("=");
      this.cookies.set(header.slice(0, separator), header.slice(separator + 1));
    }
    const data = response.status === 204 ? undefined : await response.json().catch(() => undefined);
    assert.equal(response.status, expected, method + " " + path + " " + JSON.stringify(data));
    return data as T;
  }

  socket() {
    return io(this.base, { auth: { token: this.accessToken() }, transports: ["websocket"], reconnection: false, timeout: 6000 });
  }
}

async function eventually<T>(check: () => Promise<T | undefined>, message: string, timeoutMs = 22_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const found = await check();
    if (found !== undefined) return found;
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  throw new Error(message);
}

function event<T>(socket: Socket, name: string, payload: object) {
  return socket.timeout(6000).emitWithAck(name, payload) as Promise<T>;
}

test("authenticated product flows work across an isolated API, database and queue stack", { skip: !integration, timeout: 150_000 }, async () => {
  for (const variable of ["DATABASE_URL", "MONGODB_URI", "REDIS_URL", "JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET"]) {
    assert.ok(process.env[variable], "Missing disposable " + variable);
  }
  for (const variable of ["DATABASE_URL", "MONGODB_URI", "REDIS_URL"]) {
    assert.equal(new URL(process.env[variable]!).hostname, "127.0.0.1", "Integration tests require disposable loopback services");
  }
  assert.match(new URL(process.env.DATABASE_URL!).pathname, /evermore_test/);
  assert.match(new URL(process.env.MONGODB_URI!).pathname, /evermore_test/);

  const liveRunner = process.env.EVERMORE_LIVE_RUNNER_URL;
  const liveGemini = process.env.EVERMORE_LIVE_GEMINI === "1";
  if (liveGemini) assert.ok(process.env.GEMINI_API_KEY?.trim(), "Configure GEMINI_API_KEY for the live assistant check");
  if (liveRunner) assert.equal(new URL(liveRunner).hostname, "127.0.0.1");
  const language = liveRunner ? "java" : "python";
  const code = liveRunner
    ? "public class Main { public static void main(String[] args) { java.util.Scanner s = new java.util.Scanner(System.in); if (s.hasNextLine()) System.out.print(s.nextLine()); } }"
    : "print(input())";
  let runnerReady = true;
  const runner = createServer(async (req, res) => {
    if (req.method === "GET" && req.url === "/runtimes") {
      if (!runnerReady) { res.writeHead(503).end(); return; }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(Object.values(executionLanguages).map(([language, , version]) => ({ language, version }))));
      return;
    }
    if (req.method !== "POST") { res.writeHead(404).end(); return; }
    let body = "";
    for await (const chunk of req) body += chunk;
    const spec = JSON.parse(body) as { stdin: string; run_timeout: number; run_memory_limit: number };
    assert.ok(spec.run_timeout >= 1000);
    assert.ok(spec.run_memory_limit > 16 * 1024 * 1024);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ run: { stdout: spec.stdin, stderr: "", code: 0, wall_time: 2, memory: 10000 } }));
  });
  runner.listen(0, "127.0.0.1");
  await once(runner, "listening");
  const runnerAddress = runner.address();
  assert.ok(runnerAddress && typeof runnerAddress === "object");

  async function listenPort() {
    const picker = createServer();
    picker.listen(0, "127.0.0.1");
    await once(picker, "listening");
    const address = picker.address();
    assert.ok(address && typeof address === "object");
    await new Promise<void>(resolve => picker.close(() => resolve()));
    return address.port;
  }

  let diagnostics = "";
  function gateway(port: number, startWorker: boolean) {
    const base = "http://127.0.0.1:" + port;
    const api = spawn(process.execPath, ["--import", "tsx", "src/server.ts"], {
      env: {
        ...process.env, PORT: String(port), HOST: "127.0.0.1",
        FRONTEND_URL: origin, BACKEND_URL: base, NODE_ENV: "test", START_WORKER: String(startWorker),
        PISTON_URL: liveRunner || "http://127.0.0.1:" + (typeof runnerAddress === "object" && runnerAddress ? runnerAddress.port : 0),
        GEMINI_API_KEY: liveGemini && startWorker ? process.env.GEMINI_API_KEY : "",
        GOOGLE_CLIENT_ID: startWorker ? "" : "local-google-id",
        GOOGLE_CLIENT_SECRET: startWorker ? "" : "local-google-fixture",
        GITHUB_CLIENT_ID: startWorker ? "" : "local-github-id",
        GITHUB_CLIENT_SECRET: startWorker ? "" : "local-github-fixture",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    api.stdout?.on("data", line => { diagnostics += line.toString(); });
    api.stderr?.on("data", line => { diagnostics += line.toString(); });
    return { base, api };
  }

  const main = gateway(await listenPort(), true);
  const secondary = gateway(await listenPort(), false);
  const base = main.base;
  const sockets: Socket[] = [];
  let closePostgres: (() => Promise<void>) | undefined;

  try {
    await Promise.all([main, secondary].map(({ base, api }) => eventually(async () => {
      if (api.exitCode !== null) throw new Error(diagnostics);
      const ready = await fetch(base + "/ready", { signal: AbortSignal.timeout(3000) }).catch(() => undefined);
      return ready?.ok ? true : undefined;
    }, "API did not become ready", 45_000).catch(error => {
      throw new Error(error.message + "\n" + diagnostics);
    })));
    const db = await import("../src/config/prisma.js");
    closePostgres = db.disconnectPostgres;
    const alice = new Client(base);
    const bob = new Client(secondary.base);
    const guest = new Client(base);
    for (const [provider, providerOrigin] of [["google", "https://accounts.google.com"], ["github", "https://github.com"]]) {
      const start = await fetch(secondary.base + "/api/auth/" + provider, { redirect: "manual" });
      assert.equal(start.status, 302);
      const destination = new URL(start.headers.get("location")!);
      assert.equal(destination.origin, providerOrigin);
      assert.ok(destination.searchParams.get("state"));
      assert.equal(destination.searchParams.get("code_challenge_method"), "S256");
      assert.ok(destination.searchParams.get("code_challenge"));
      assert.equal(destination.searchParams.get("redirect_uri"), secondary.base + "/api/auth/" + provider + "/callback");
    }
    if (!liveRunner) {
      await guest.request("/ready/runner", 200);
      runnerReady = false;
      await guest.request("/ready/runner", 503);
      await guest.request("/ready", 200);
      runnerReady = true;
      await guest.request("/ready/runner", 200);
    }
    const tag = randomUUID().slice(0, 6);
    const password = "local-fixture-password";
    const register = (client: Client, name: string) => client.request<{ user: { id: string; username: string } }>("/api/auth/register", 201, {
      username: name + tag, email: name + tag + "@example.test", password,
    });
    const a = (await register(alice, "alice")).user;
    await register(bob, "bob");
    await alice.request("/api/user/me", 200);
    await alice.request("/api/auth/connections", 200);
    for (const path of ["/api/contests", "/api/platform/leaderboard", "/api/platform/progress", "/api/platform/notifications"]) {
      await alice.request(path, 404);
    }
    await alice.request("/api/auth/refresh", 204, {});
    await guest.request("/api/user/me", 401);
    await alice.request("/api/admin/problems", 403, {});
    await db.default.user.update({ where: { id: a.id }, data: { role: "SETTER" } });

    const problem = await alice.request<{ id: string }>("/api/admin/problems", 201, {
      title: "Echo fixture", slug: "echo-" + tag, externalId: 1, difficulty: "EASY", description: "Return the input.",
      testCases: [{ input: "sample", expectedOutput: "sample", isHidden: false },
        { input: "hidden fixture", expectedOutput: "hidden fixture", isHidden: true }],
    });
    await db.default.problem.update({ where: { id: problem.id }, data: { timeLimitMs: 3000 } });
    const detail = await guest.request<{ testCases: unknown[] }>("/api/problems/" + problem.id, 200);
    const assistantPath = "/api/ai/problems/" + problem.id;
    const assistant = await bob.request<{ message: string }>(assistantPath, 503, { message: "What is a loop?" });
    assert.match(assistant.message, /coding assistant is unavailable/i);
    if (liveGemini) {
      const answer = await alice.request<{ reply: string; provider: string }>(assistantPath, 200, { message: "Give a one-sentence hint about reading standard input." });
      assert.equal(answer.provider, "Gemini");
      assert.ok(answer.reply.trim());
    }
    await alice.request("/api/problems/" + problem.id + "/run", 400, { language: "unsupported", code });
    await alice.request("/api/problems/" + randomUUID() + "/run", 404, { language, code });
    assert.equal(detail.testCases.length, 1);
    assert.equal((await alice.request<{ status: string }>("/api/problems/" + problem.id + "/run", 200, { language, code })).status, "ACCEPTED");
    const requestKey = randomUUID();
    const submission = await alice.request<{ id: string }>("/api/submissions", 202, { problemId: problem.id, code, language }, "POST",
      { "Idempotency-Key": requestKey });
    const replay = await alice.request<{ id: string }>("/api/submissions", 202, { problemId: problem.id, code, language }, "POST",
      { "Idempotency-Key": requestKey });
    assert.equal(replay.id, submission.id);
    await bob.request("/api/submissions/" + submission.id, 404);
    await eventually(async () => {
      const result = await alice.request<{ status: string; verdict?: string }>("/api/submissions/" + submission.id, 200);
      return result.status === "COMPLETED" && result.verdict === "ACCEPTED" ? result : undefined;
    }, "Submission was not judged");
    assert.equal((await alice.request<{ totalSolved: number }>("/api/user/me", 200)).totalSolved, 1);

    const room = await alice.request<{ id: string; roomCode: string }>("/api/rooms", 201, { name: "Pair programming" });
    await bob.request("/api/rooms/" + room.id, 404);
    await bob.request("/api/rooms/join", 200, { roomCode: room.roomCode });
    const first = alice.socket();
    const second = bob.socket();
    sockets.push(first, second);
    await Promise.all([first, second].map(socket => new Promise<void>((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("connect_error", reject);
    })));
    const firstJoin = await event<{ success: boolean; codeState: string }>(first, "workspace:join", { roomId: room.id });
    const secondJoin = await event<{ success: boolean; codeState: string }>(second, "workspace:join", { roomId: room.id });
    assert.equal(firstJoin.success, true);
    assert.equal(secondJoin.success, true);
    const firstDoc = new Y.Doc();
    const secondDoc = new Y.Doc();
    Y.applyUpdate(firstDoc, Buffer.from(firstJoin.codeState, "base64"));
    Y.applyUpdate(secondDoc, Buffer.from(secondJoin.codeState, "base64"));
    const startingVector = Y.encodeStateVector(firstDoc);
    firstDoc.getText("code").insert(0, "// Alice\n");
    secondDoc.getText("code").insert(0, "// Bob\n");
    const remoteFirst = new Promise<Uint8Array>(resolve => first.once("workspace:code_delta", data => resolve(new Uint8Array(data.update))));
    const remoteSecond = new Promise<Uint8Array>(resolve => second.once("workspace:code_delta", data => resolve(new Uint8Array(data.update))));
    first.emit("workspace:code_delta", { roomId: room.id, update: Y.encodeStateAsUpdate(firstDoc, startingVector) });
    second.emit("workspace:code_delta", { roomId: room.id, update: Y.encodeStateAsUpdate(secondDoc, startingVector) });
    Y.applyUpdate(firstDoc, await remoteFirst);
    Y.applyUpdate(secondDoc, await remoteSecond);
    assert.equal(firstDoc.getText("code").toString(), secondDoc.getText("code").toString());
    assert.match(firstDoc.getText("code").toString(), /Alice/);
    assert.match(firstDoc.getText("code").toString(), /Bob/);
    firstDoc.destroy();
    secondDoc.destroy();
    await event(first, "chat:send", { roomId: room.id, content: "Ready to pair?" });
    const chat = await bob.request<{ content: string }[]>("/api/messages/" + room.id + "/messages", 200);
    assert.equal(chat[0]?.content, "Ready to pair?");
    const whiteboard = { __tldrawJson: JSON.stringify({ document: { store: {}, schema: {} } }) };
    const saved = await event<{ success: boolean; revision: number }>(first, "whiteboard:save_snapshot", {
      roomId: room.id, revision: 0, snapshot: whiteboard,
    });
    assert.equal(saved.success, true);
    const remoteWhiteboard = await event<{ success: boolean; revision: number; snapshot: object }>(
      second, "whiteboard:request_init", { roomId: room.id },
    );
    assert.equal(remoteWhiteboard.revision, saved.revision);
    assert.deepEqual(remoteWhiteboard.snapshot, whiteboard);
    await alice.request("/api/rooms/" + room.id, 200, { problemId: problem.id }, "PUT");
    assert.equal((await bob.request<{ problemId: string }>("/api/rooms/" + room.id, 200)).problemId, problem.id);
    if (liveGemini) {
      const answer = await alice.request<{ reply: string; provider: string }>("/api/ai/workspaces/" + room.id, 200, { message: "What is a loop?" });
      assert.equal(answer.provider, "Gemini");
      assert.ok(answer.reply.trim());
    }

    const lobby = await alice.request<{ id: string }>("/api/battles/matchmake", 200, { stakeAmount: 50 });
    const joined = await bob.request<{ id: string; status: string }>("/api/battles/matchmake", 200, { stakeAmount: 50 });
    await alice.request(assistantPath, 403, { message: "What is a loop?" });
    assert.equal(joined.id, lobby.id);
    assert.equal(joined.status, "RUNNING");
    const ranked = await event<{ success: boolean; submissionId: string }>(first, "battle:submit", {
      battleId: lobby.id, code, language,
    });
    assert.equal(ranked.success, true);
    await eventually(async () => {
      const battle = await alice.request<{ winnerId?: string }>("/api/battles/" + lobby.id, 200);
      return battle.winnerId === a.id ? battle : undefined;
    }, "Accepted battle submission did not settle");
    const winner = await alice.request<{ rating: number }>("/api/user/me", 200);
    const opponent = await bob.request<{ rating: number }>("/api/user/me", 200);
    assert.ok(winner.rating > opponent.rating);

    const [runA, runB] = await Promise.all([
      event<{ success: boolean }>(first, "workspace:run_code", { roomId: room.id, language, code }),
      event<{ success: boolean }>(second, "workspace:run_code", { roomId: room.id, language, code }),
    ]);
    assert.equal(Number(runA.success) + Number(runB.success), 1);
    await db.default.user.updateMany({ where: { username: { in: [a.username, "bob" + tag] } }, data: { coins: 0 } });
    const rematch = await alice.request<{ id: string }>("/api/battles", 201, { stakeAmount: 0, inviteUsername: "bob" + tag });
    const invites = await bob.request<{ id: string }[]>("/api/battles/user/me", 200);
    assert.ok(invites.some(battle => battle.id === rematch.id));
    await bob.request("/api/battles/" + rematch.id + "/join", 200, {});
    const settlements = await Promise.all([
      event<{ success: boolean }>(first, "battle:forfeit", { battleId: rematch.id }),
      event<{ success: boolean }>(second, "battle:forfeit", { battleId: rematch.id }),
    ]);
    assert.equal(settlements.filter(result => result.success).length, 1);
    assert.equal(await db.default.coinTransaction.count({ where: { battleId: rematch.id } }), 0);

    await alice.request("/api/rooms/" + room.id, 200, undefined, "DELETE");
    await bob.request("/api/rooms/" + room.id, 404);
    await alice.request("/api/auth/logout", 204, {});
    await alice.request("/api/user/me", 401);
    await alice.request("/api/auth/login", 200, { identifier: a.username, password });
    for (const path of ["/forgot", "/reset", "/verify", "/verify/request"]) {
      await alice.request("/api/auth" + path, 404, {});
    }
  } finally {
    for (const socket of sockets) socket.disconnect();
    main.api.kill();
    secondary.api.kill();
    await closePostgres?.();
    await new Promise<void>(resolve => runner.close(() => resolve()));
  }
});

