import { useEffect, useState } from "react";
import type { Socket } from "socket.io-client";
import type { editor } from "monaco-editor";
import * as Y from "yjs";

const remote = Symbol("remote");

export function useSharedCode(socket: Socket | null, roomId: string | undefined) {
  const [doc] = useState(() => new Y.Doc());
  const [code, setCode] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!socket || !roomId) return;
    const text = doc.getText("code");
    const syncText = () => setCode(text.toString());
    let updates: Uint8Array[] = [];
    let timer: number | undefined;
    function flush() {
      window.clearTimeout(timer);
      timer = undefined;
      if (updates.length && socket?.connected) {
        socket.emit("workspace:code_delta", { roomId, update: Y.mergeUpdates(updates) });
      }
      updates = [];
    }
    const send = (update: Uint8Array, origin: unknown) => {
      if (origin === remote || !socket.connected) return;
      updates.push(update);
      timer ??= window.setTimeout(flush, 120);
    };
    const receive = (message: { roomId: string; update: ArrayBuffer }) => {
      if (message.roomId === roomId) Y.applyUpdate(doc, new Uint8Array(message.update), remote);
    };
    text.observe(syncText);
    doc.on("update", send);
    socket.on("workspace:code_delta", receive);
    window.addEventListener("pagehide", flush);
    return () => {
      flush();
      window.removeEventListener("pagehide", flush);
      text.unobserve(syncText);
      doc.off("update", send);
      socket.off("workspace:code_delta", receive);
    };
  }, [doc, socket, roomId]);

  function synchronize(state: string) {
    const update = Uint8Array.from(atob(state), character => character.charCodeAt(0));
    const localChanges = Y.encodeStateAsUpdate(doc, Y.encodeStateVectorFromUpdate(update));
    Y.applyUpdate(doc, update, remote);
    if (socket?.connected && localChanges.length > 2) {
      socket.emit("workspace:code_delta", { roomId, update: localChanges });
    }
    setCode(doc.getText("code").toString());
    setReady(true);
  }

  function applyEditorChange(value: string, changes: editor.IModelContentChange[]) {
    const text = doc.getText("code");
    if (!ready || code === value || text.toString() === value || value.length > 90_000) return;
    doc.transact(() => {
      for (const change of [...changes].sort((left, right) => right.rangeOffset - left.rangeOffset)) {
        text.delete(change.rangeOffset, change.rangeLength);
        text.insert(change.rangeOffset, change.text);
      }
    });
  }

  function replaceCode(value: string) {
    const text = doc.getText("code");
    if (!ready || value.length > 90_000 || text.toString() === value) return;
    doc.transact(() => {
      text.delete(0, text.length);
      text.insert(0, value);
    });
  }

  return { code, ready, synchronize, applyEditorChange, replaceCode };
}

