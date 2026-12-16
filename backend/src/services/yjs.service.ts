import * as Y from "yjs";
import { getBullMqConnection } from "../config/redis.js";
import { snapshotRepository } from "../repositories/snapshot.repository.js";

const STORE_TTL = 7 * 24 * 60 * 60;
const LIMIT = 850_000;
const keyFor = (roomId: string) => "workspace:document:" + roomId;
type Snapshot = { version: number; state: string };
type Pending = { snapshot: Snapshot; timer: ReturnType<typeof setTimeout> };
const pending = new Map<string, Pending>();

function encode(doc: Y.Doc) {
  return Buffer.from(Y.encodeStateAsUpdate(doc)).toString("base64");
}

async function read(roomId: string, initialCode: string) {
  const redis = getBullMqConnection();
  const key = keyFor(roomId);
  const current = await redis.get(key);
  if (current) return current;
  const stored = await snapshotRepository.getYjsSnapshot(roomId);
  let snapshot: Snapshot;
  if (stored) {
    snapshot = { version: stored.version, state: stored.documentState };
  } else {
    const doc = new Y.Doc();
    if (initialCode) doc.getText("code").insert(0, initialCode);
    snapshot = { version: 1, state: encode(doc) };
    doc.destroy();
  }
  const initialized = JSON.stringify(snapshot);
  const created = await redis.set(key, initialized, "EX", STORE_TTL, "NX");
  const value = created ? initialized : await redis.get(key);
  if (!value) throw new Error("Workspace document cache is unavailable");
  return value;
}

function scheduleSave(roomId: string, snapshot: Snapshot) {
  const existing = pending.get(roomId);
  if (existing) {
    if (snapshot.version > existing.snapshot.version) existing.snapshot = snapshot;
    return;
  }
  const entry: Pending = { snapshot, timer: setTimeout(() => {
    void flush(roomId).catch(() => {
      console.error("Could not save workspace document", roomId);
      const current = entry.snapshot;
      scheduleSave(roomId, current);
    });
  }, 1200) };
  pending.set(roomId, entry);
}

async function flush(roomId: string) {
  const entry = pending.get(roomId);
  if (!entry) return;
  pending.delete(roomId);
  clearTimeout(entry.timer);
  await snapshotRepository.saveYjsSnapshot(roomId, entry.snapshot.state, entry.snapshot.version);
}

export const yjsService = {
  async state(roomId: string, initialCode: string) {
    return (JSON.parse(await read(roomId, initialCode)) as Snapshot).state;
  },

  async apply(roomId: string, initialCode: string, update: Uint8Array) {
    const redis = getBullMqConnection();
    const key = keyFor(roomId);
    for (let attempt = 0; attempt < 12; attempt++) {
      const expected = await read(roomId, initialCode);
      const previous = JSON.parse(expected) as Snapshot;
      const doc = new Y.Doc();
      let snapshot: Snapshot;
      try {
        Y.applyUpdate(doc, Buffer.from(previous.state, "base64"));
        Y.applyUpdate(doc, update);
        if (doc.getText("code").length > 90_000) throw new Error("Editor text is too large");
        snapshot = { version: previous.version + 1, state: encode(doc) };
        if (snapshot.state.length > LIMIT) throw new Error("Editor revision history is too large");
      } finally {
        doc.destroy();
      }
      if (snapshot.state === previous.state) return;
      const changed = await redis.eval(
        "if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3]); return 1",
        1, key, expected, JSON.stringify(snapshot), STORE_TTL,
      );
      if (changed === 1) {
        scheduleSave(roomId, snapshot);
        return;
      }
    }
    throw new Error("The workspace is busy. Reconnect to synchronize your edits.");
  },

  async forget(roomId: string) {
    const entry = pending.get(roomId);
    if (entry) clearTimeout(entry.timer);
    pending.delete(roomId);
    await getBullMqConnection().del(keyFor(roomId));
  },

  async flushAll() {
    await Promise.all(Array.from(pending.keys(), roomId => flush(roomId)));
  },
};

