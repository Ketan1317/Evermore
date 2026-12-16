import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { AppLayout } from "../components/AppLayout";
import { CustomLanguageSelect } from "../components/CustomLanguageSelect";
import { ListSkeleton } from "../components/Skeleton";
import { Modal } from "../components/Modal";
import { useAuth } from "../context/auth-context";
import { apiRequest } from "../api/client";
import type { Room } from "../types/index.js";
import {
  Plus,
  ArrowRight,
  Loader2,
  RefreshCw,
  Code2,
  Check,
  Copy,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

const ROOM_LANGUAGE_OPTIONS = [
  { id: "javascript", label: "JavaScript", monacoLang: "javascript" },
  { id: "typescript", label: "TypeScript", monacoLang: "typescript" },
  { id: "python", label: "Python", monacoLang: "python" },
  { id: "java", label: "Java", monacoLang: "java" },
  { id: "cpp", label: "C++", monacoLang: "cpp" },
  { id: "c", label: "C", monacoLang: "c" },
  { id: "go", label: "Go", monacoLang: "go" },
];

export const CollaborativeHubPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [newRoomName, setNewRoomName] = useState("");
  const [newRoomLang, setNewRoomLang] = useState("javascript");
  const [joinRoomCode, setJoinRoomCode] = useState("");
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [roomToDelete, setRoomToDelete] = useState<Room | null>(null);
  const [deletingRoom, setDeletingRoom] = useState(false);

  const isRoomOwner = (r: Room) =>
    Boolean(
      user &&
        ((typeof r.creatorId === "string"
          ? r.creatorId === user.id
          : r.creatorId?.id === user.id || r.creatorId?._id === user.id) ||
          r.members?.some(
            (m) =>
              m.role === "OWNER" &&
              (typeof m.userId === "string"
                ? m.userId === user.id
                : m.userId?.id === user.id || m.userId?._id === user.id)
          ))
    );

  const handleDeleteWorkspace = async () => {
    if (!roomToDelete || deletingRoom) return;
    setDeletingRoom(true);
    try {
      await apiRequest(`/api/rooms/${roomToDelete.id}`, { method: "DELETE" });
      setRooms((prev) => prev.filter((item) => item.id !== roomToDelete.id));
      toast.success(`Deleted "${roomToDelete.name}".`);
      setRoomToDelete(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to delete workspace.");
    } finally {
      setDeletingRoom(false);
    }
  };

  const [refreshIndex, setRefreshIndex] = useState(0);
  const [loadError, setLoadError] = useState("");
  const loadData = () => {
    setLoading(true);
    setRefreshIndex(value => value + 1);
  };

  useEffect(() => {
    let active = true;
    void apiRequest<Room[]>("/api/rooms/user/me").then(
      result => { if (active) { setRooms(result); setLoadError(""); } },
      () => { if (active) setLoadError("Could not load history. Try refreshing."); },
    ).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refreshIndex]);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim() || creating) return;
    setCreating(true);
    try {
      const room = await apiRequest<Room>("/api/rooms", {
        method: "POST",
        body: JSON.stringify({ name: newRoomName.trim(), language: newRoomLang }),
      });
      toast.success(`Workspace "${room.name}" is ready.`);
      navigate(`/workspace/${room.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't create the workspace. Please try again.");
      setCreating(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinRoomCode.trim() || joining) return;
    setJoining(true);
    try {
      const room = await apiRequest<Room>("/api/rooms/join", {
        method: "POST",
        body: JSON.stringify({ roomCode: joinRoomCode.trim().toUpperCase() }),
      });
      toast.success(`Entered "${room.name}".`);
      navigate(`/workspace/${room.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to join workspace. Double-check the 6-character invite code.");
      setJoining(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCode(text);
    toast.success("Invite code copied to clipboard.");
    setTimeout(() => setCopiedCode(null), 2000);
  };

  return (
    <AppLayout>
      {loadError && <p role="alert" className="px-5 py-3 text-[#F87171]">{loadError}</p>}
      <div className="px-6 py-8 md:px-10 md:py-10 max-w-5xl w-full mx-auto space-y-8 font-sans">
        {/* Sleek Typographic Hero Section */}
        <section className="pb-7 border-b border-[#2C303A]/80 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-2.5 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-[11px] font-mono font-semibold uppercase tracking-wider text-[#34D399]">
                <Code2 className="w-3.5 h-3.5" />
                <span>Real-Time Coding Studio</span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">
                Build Together. Think Visually.
              </h1>

              <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">
                Launch an instant collaborative workspace for pair programming, mock interviews, or system design prep. Share a 6-character code to edit together with live teammate cursors, sketch diagrams on the whiteboard, execute code in 7 languages, and consult the built-in AI assistant.
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <span className="px-2.5 py-1.5 rounded-lg bg-[#101116] border border-[#2C303A] text-xs font-mono text-[#A1A1AA]">
                {rooms.length} {rooms.length === 1 ? "workspace" : "workspaces"}
              </span>
              <button
                onClick={loadData}
                disabled={loading}
                className="h-8 px-3 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-50 rounded-lg border border-[#2C303A] bg-[#101116] hover:bg-[#1F222B] transition flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin text-[#4776F5]" : ""}`} />
                <span>{loading ? "Refreshing..." : "Refresh"}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-0 sm:divide-x divide-[#2C303A]/70 pt-2">
            <div className="sm:pr-6 space-y-1">
              <div className="text-[11px] font-mono font-semibold text-[#4776F5]">
                Live Shared Editor
              </div>
              <p className="text-xs text-[#71717A] leading-relaxed">
                See teammate cursors and edits in real time with synced room chat.
              </p>
            </div>
            <div className="sm:px-6 space-y-1">
              <div className="text-[11px] font-mono font-semibold text-[#34D399]">
                Interactive Whiteboard
              </div>
              <p className="text-xs text-[#71717A] leading-relaxed">
                Diagram architectures, trees, and workflows alongside your code.
              </p>
            </div>
            <div className="sm:pl-6 space-y-1">
              <div className="text-[11px] font-mono font-semibold text-[#FBBF24]">
                Run &amp; AI Assistant
              </div>
              <p className="text-xs text-[#71717A] leading-relaxed">
                Execute solutions in 7 languages and get instant debugging guidance.
              </p>
            </div>
          </div>
        </section>

        {/* Sleek Two-Column Create / Join Section */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pb-8 border-b border-[#2C303A]/80">
          {/* Create Workspace */}
          <div className="space-y-4 md:pr-8 md:border-r md:border-[#2C303A]/70">
            <div>
              <h2 className="text-sm font-semibold text-[#F4F4F5] flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#4776F5]" />
                <span>Create Workspace</span>
              </h2>
              <p className="text-xs text-[#A1A1AA] mt-0.5">
                Start a shared coding session with instant editing sync and a visual whiteboard.
              </p>
            </div>

            <form onSubmit={handleCreateRoom} className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1.5">
                  Workspace Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. System Design Prep or Pair Interview"
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  className="w-full h-9 px-3 bg-[#101116] border border-[#2C303A] focus:border-[#4776F5] rounded-lg text-xs text-[#F4F4F5] placeholder-[#71717A] outline-none transition"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1.5">
                    Default Language
                  </label>
                  <CustomLanguageSelect
                    value={newRoomLang}
                    onChange={setNewRoomLang}
                    options={ROOM_LANGUAGE_OPTIONS}
                    align="left"
                    fullWidth
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={creating}
                    className="w-full h-9 px-3 bg-[#4776F5] hover:bg-[#3B63D9] disabled:opacity-50 text-[#F4F4F5] font-semibold text-xs rounded-lg transition flex items-center justify-center gap-1.5"
                  >
                    {creating ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>{creating ? "Creating..." : "Create Workspace"}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>

          {/* Join with Code */}
          <div className="space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-[#F4F4F5] flex items-center gap-2">
                  <ArrowRight className="w-4 h-4 text-[#34D399]" />
                  <span>Join via Invite Code</span>
                </h2>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  Enter a teammate's 6-character invite code to jump into their session.
                </p>
              </div>

              <form onSubmit={handleJoinRoom} className="space-y-3.5">
                <div>
                  <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1.5">
                    6-Character Invite Code
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={6}
                      placeholder="e.g. RGTRYT"
                      value={joinRoomCode}
                      onChange={(e) => setJoinRoomCode(e.target.value.toUpperCase())}
                      className="flex-1 h-9 px-3 bg-[#101116] border border-[#2C303A] focus:border-[#4776F5] rounded-lg text-xs font-mono font-bold tracking-widest text-[#F4F4F5] placeholder-[#71717A] uppercase outline-none transition"
                      required
                    />
                    <button
                      type="submit"
                      disabled={joining || !joinRoomCode.trim()}
                      className="h-9 px-4 bg-[#101116] hover:bg-[#1F222B] border border-[#2C303A] hover:border-[#4776F5]/50 disabled:opacity-50 text-xs font-medium text-[#F4F4F5] rounded-lg transition flex items-center gap-1.5 shrink-0"
                    >
                      <span>{joining ? "Entering..." : "Join"}</span>
                      {joining ? (
                        <Loader2 className="w-3 h-3 animate-spin text-[#4776F5]" />
                      ) : (
                        <ArrowRight className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                </div>
              </form>
            </div>

            <p className="text-[11px] font-mono text-[#71717A]">
              Code edits and whiteboard diagrams stay saved and synced automatically.
            </p>
          </div>
        </div>

        {/* Sleek Workspaces Directory */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#F4F4F5]">
                Your Workspaces
              </h2>
              <p className="text-xs text-[#A1A1AA] mt-0.5">
                Reopen an existing session, copy its invite code, or manage rooms you created.
              </p>
            </div>
            <span className="text-xs font-mono text-[#71717A]">
              {rooms.length} total
            </span>
          </div>

          {loading ? (
            <ListSkeleton rows={4} />
          ) : rooms.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#A1A1AA] space-y-2 flex flex-col items-center border-t border-[#2C303A]/60">
              <div className="h-10 w-10 rounded-xl bg-[#101116] border border-[#2C303A] flex items-center justify-center text-[#4776F5]">
                <Code2 className="w-5 h-5" />
              </div>
              <p className="font-semibold text-[#F4F4F5]">No active workspaces yet</p>
              <p className="text-[11px] text-[#71717A] max-w-xs">
                Create a shared workspace above or enter a teammate's invite code to start coding together.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#2C303A]/45 border-t border-[#2C303A]/60">
              {rooms.map((r) => (
                <div
                  key={r.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => navigate(`/workspace/${r.id}`)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      navigate(`/workspace/${r.id}`);
                    }
                  }}
                  className="py-3 px-2.5 hover:bg-[#101116] transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 group cursor-pointer"
                >
                  <div className="min-w-0 flex items-center gap-3">
                    <div className="w-7 h-7 rounded bg-[#1F222B] flex items-center justify-center text-[#4776F5] shrink-0 font-mono text-[11px] font-bold uppercase">
                      {r.language?.slice(0, 2) || "JS"}
                    </div>
                    <div className="min-w-0">
                      <div className="font-medium text-xs text-[#F4F4F5] group-hover:text-[#4776F5] transition truncate">
                        {r.name}
                      </div>
                      <div className="text-[10px] font-mono text-[#71717A] mt-0.5 flex items-center gap-2">
                        <span>{r.language}</span>
                        <span>•</span>
                        <span className="text-[#34D399]">
                          {r.members?.length === 1 ? "1 collaborator" : `${r.members?.length || 1} collaborators`}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        copyToClipboard(r.roomCode);
                      }}
                      className="px-2 py-0.5 bg-[#181A20] hover:bg-[#1F222B] text-[10px] text-[#A1A1AA] font-mono rounded border border-[#2C303A] transition flex items-center gap-1"
                      title="Copy invite code"
                    >
                      <span>{r.roomCode}</span>
                      {copiedCode === r.roomCode ? (
                        <Check className="w-3 h-3 text-[#34D399]" />
                      ) : (
                        <Copy className="w-3 h-3 text-[#71717A]" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/workspace/${r.id}`);
                      }}
                      className="px-2.5 py-1 bg-[#1F222B] hover:bg-[#2C303A] text-xs font-medium text-[#F4F4F5] rounded transition flex items-center gap-1"
                    >
                      <span>Open</span>
                      <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition" />
                    </button>

                    {isRoomOwner(r) && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRoomToDelete(r);
                        }}
                        aria-label={`Delete ${r.name}`}
                        title="Delete Workspace"
                        className="p-1.5 text-[#71717A] hover:text-[#F87171] hover:bg-[#F87171]/10 rounded transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Delete Workspace Confirmation Modal */}
      <Modal
        isOpen={Boolean(roomToDelete)}
        onClose={() => !deletingRoom && setRoomToDelete(null)}
        ariaLabel="Delete workspace confirmation"
        maxWidthClass="max-w-sm"
      >
        <div className="bg-[#181A20] border border-[#2C303A] rounded-xl p-5 w-full shadow-2xl space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-[#F87171]/10 border border-[#F87171]/30 flex items-center justify-center text-[#F87171] shrink-0">
              <Trash2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[#F4F4F5] truncate">
                Delete &ldquo;{roomToDelete?.name}&rdquo;?
              </h3>
              <p className="text-[11px] text-[#A1A1AA]">
                This action cannot be undone
              </p>
            </div>
          </div>

          <p className="text-xs text-[#A1A1AA] leading-relaxed">
            Deleting this workspace permanently removes its shared code, whiteboard, and session history for all collaborators.
          </p>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={deletingRoom}
              onClick={() => setRoomToDelete(null)}
              className="px-3.5 py-1.5 bg-[#1F222B] hover:bg-[#2C303A] text-[#F4F4F5] text-xs font-medium rounded-lg border border-[#2C303A] transition disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deletingRoom}
              onClick={handleDeleteWorkspace}
              className="px-3.5 py-1.5 bg-[#F87171] hover:bg-[#EF4444] text-[#0D0E12] text-xs font-semibold rounded-lg transition flex items-center gap-1.5 disabled:opacity-50"
            >
              {deletingRoom && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Delete Workspace
            </button>
          </div>
        </div>
      </Modal>
    </AppLayout>
  );
};

export default CollaborativeHubPage;
