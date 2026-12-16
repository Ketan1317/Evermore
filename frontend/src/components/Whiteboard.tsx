import { useEffect, useState } from "react";
import { Tldraw, getSnapshot, loadSnapshot, type Editor, type RecordsDiff, type TLRecord, type TLStoreSnapshot } from "tldraw";
import "tldraw/tldraw.css";
import { useSocket } from "../context/socket-context";
import { useTheme } from "../context/theme-context";
import type { StoredWhiteboard } from "../types";

interface SnapshotMessage {
  snapshot?: StoredWhiteboard | null;
  revision: number;
}

function readSnapshot(snapshot: unknown): TLStoreSnapshot | undefined {
  try {
    const wrapped = snapshot as StoredWhiteboard | null;
    const value: unknown = typeof snapshot === "string" ? JSON.parse(snapshot) :
      typeof wrapped?.__tldrawJson === "string" ? JSON.parse(wrapped.__tldrawJson) : snapshot;
    if (!value || typeof value !== "object") return;
    const document = "document" in value ? value.document : value;
    if (document && typeof document === "object" && "store" in document && "schema" in document) {
      return document as TLStoreSnapshot;
    }
  } catch {
    return;
  }
}

export function Whiteboard({ roomId }: { roomId: string }) {
  const { socket, connected } = useSocket();
  const { theme } = useTheme();
  const [editor, setEditor] = useState<Editor | null>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    editor?.user.updateUserPreferences({ colorScheme: theme });
  }, [editor, theme]);

  useEffect(() => {
    if (!editor || !socket || !connected || !roomId) return;
    let revision = 0;
    let ready = false;
    let disposed = false;
    let dirty = false;
    let saving = false;

    function initialize() {
      socket?.emit("whiteboard:request_init", { roomId }, (result: SnapshotMessage & { success: boolean }) => {
        if (disposed || !result.success || !editor) return;
        const snapshot = readSnapshot(result.snapshot);
        if (snapshot) loadSnapshot(editor.store, snapshot);
        revision = result.revision;
        ready = true;
        dirty = false;
      });
    }

    function save() {
      if (!editor || !ready || !dirty || saving || !socket?.connected) return;
      const document = getSnapshot(editor.store).document;
      const snapshot = { __tldrawJson: JSON.stringify({ document }) };
      if (snapshot.__tldrawJson.length > 240_000) {
        setStatus("This board is too large to save. Remove unused content.");
        return;
      }
      dirty = false;
      saving = true;
      socket.timeout(4000).emit("whiteboard:save_snapshot", { roomId, snapshot, revision },
        (error: Error | null, result?: { success: boolean; revision: number; conflict?: boolean }) => {
          saving = false;
          if (disposed) return;
          if (error || !result) {
            dirty = true;
            setStatus("The whiteboard could not connect to storage.");
          } else if (result.success) {
            revision = result.revision;
            setStatus("");
          } else if (result.conflict) {
            setStatus("The board changed on another device. Reloading the saved board.");
            initialize();
          } else {
            dirty = true;
            setStatus("The whiteboard could not be saved.");
          }
        });
    }

    const onRemote = ({ changes }: { changes: RecordsDiff<TLRecord> }) => {
      if (!editor || !ready) return;
      try {
        editor.store.mergeRemoteChanges(() => editor.store.applyDiff(changes));
        dirty = true;
      } catch {
        initialize();
      }
    };
    const onRevision = ({ revision: saved }: { revision: number }) => {
      if (!saving) revision = Math.max(revision, saved);
    };

    socket.on("whiteboard:update", onRemote);
    socket.on("whiteboard:saved", onRevision);
    const unlisten = editor.store.listen(({ changes }) => {
      if (!ready) return;
      dirty = true;
      socket.emit("whiteboard:update", { roomId, changes });
    }, { source: "user", scope: "document" });
    const timer = window.setInterval(save, 1500);
    window.addEventListener("pagehide", save);
    initialize();

    return () => {
      save();
      disposed = true;
      window.clearInterval(timer);
      window.removeEventListener("pagehide", save);
      unlisten();
      socket.off("whiteboard:update", onRemote);
      socket.off("whiteboard:saved", onRevision);
    };
  }, [editor, socket, roomId, connected]);

  return <div className="absolute inset-0">
    {(!connected || status) && <p role="status" className="absolute right-2 top-2 z-10 rounded bg-[#101116] px-3 py-2 text-xs">
      {connected ? status : "Reconnecting to the whiteboard…"}
    </p>}
    <Tldraw onMount={setEditor} licenseKey={import.meta.env.VITE_TLDRAW_LICENSE_KEY} />
  </div>;
}

