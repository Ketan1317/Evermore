import { CodingAssistant } from "../components/CodingAssistant";
import React, { useState, useEffect, useRef, lazy, Suspense } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Editor, { type Monaco } from "../components/CodeEditor";
import type { editor } from "monaco-editor";
import { useSharedCode } from "../utils/useSharedCode";
import { useAuth } from "../context/auth-context";
import { LoadingLabel, RequestFeedback } from "../components/RequestFeedback";
import { useSocket } from "../context/socket-context";
import { useTheme } from "../context/theme-context";
import { apiRequest } from "../api/client";
import type { Problem, Room, Message, ExecutionLockStatus, ActionReply } from "../types/index.js";
import {
  registerAllEditorThemes,
  getStoredPreferences,
  resolveEditorTheme,
  type EditorPreferences,
} from "../utils/editorThemes";
import { EditorPreferencesModal } from "../components/EditorPreferencesModal";
import { UserAvatar } from "../components/UserAvatar";
import { BrandLogo } from "../components/BrandLogo";
import { Modal } from "../components/Modal";
import { WorkspaceSkeleton, TopProgressBar } from "../components/Skeleton";
import {
  Sliders,
  Play,
  ArrowLeft,
  Code2,
  PenTool,
  Copy,
  Check,
  MessageSquare,
  Bot,
  Users,
  Loader2,
  Sun,
  Moon,
  AlertTriangle,
  X,
  Trash2,
  LogOut,
} from "lucide-react";
import { CustomLanguageSelect } from "../components/CustomLanguageSelect";
import { toast } from "sonner";

const Whiteboard = lazy(() => import("../components/Whiteboard").then(module => ({ default: module.Whiteboard })));

type Cursor = { lineNumber: number; column: number };
interface Collaborator {
  userId: string;
  username: string;
  avatarUrl?: string;
  color?: string;
  cursor?: Cursor;
}
interface WorkspaceOutput {
  stdout: string; stderr: string; compileError: string; exitCode: number | null;
  runtime: number; runner?: { userId: string; username: string };
}

const SUPPORTED_LANGUAGES = [
  { id: "javascript", label: "JavaScript", monaco: "javascript" },
  { id: "typescript", label: "TypeScript", monaco: "typescript" },
  { id: "python", label: "Python", monaco: "python" },
  { id: "java", label: "Java", monaco: "java" },
  { id: "cpp", label: "C++", monaco: "cpp" },
  { id: "c", label: "C", monaco: "c" },
  { id: "go", label: "Go", monaco: "go" },
];

const COMMON_STARTER_CODES: Record<string, string> = {
  javascript: `// Evermore Collaborative Code Editor
function main() {
    console.log("Hello from Evermore Collaborative Workspace!");
}

main();
`,
  typescript: `// Evermore Collaborative Code Editor
function greet(name: string): string {
    return \`Hello, \${name}! Welcome to Evermore.\`;
}

console.log(greet("Developer"));
`,
  python: `# Evermore Collaborative Code Editor
def main():
    print("Hello from Evermore Collaborative Workspace!")

if __name__ == "__main__":
    main()
`,
  java: `// Evermore Collaborative Code Editor
public class Main {
    public static void main(String[] args) {
        System.out.println("Hello from Evermore Collaborative Workspace!");
    }
}
`,
  cpp: `// Evermore Collaborative Code Editor
#include <iostream>

int main() {
    std::cout << "Hello from Evermore Collaborative Workspace!" << std::endl;
    return 0;
}
`,
  c: `// Evermore Collaborative Code Editor
#include <stdio.h>

int main() {
    printf("Hello from Evermore Collaborative Workspace!\\n");
    return 0;
}
`,
  go: `// Evermore Collaborative Code Editor
package main

import "fmt"

func main() {
    fmt.Println("Hello from Evermore Collaborative Workspace!")
}
`,
};

export function WorkspacePage() {
  const { roomId } = useParams<{ roomId: string }>();
  return <WorkspaceEditor key={roomId} />;
}

const WorkspaceEditor: React.FC = () => {
  const { roomId } = useParams<{ roomId: string }>();
  const { user } = useAuth();
  const userId = user?.id;
  const { socket } = useSocket();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  // Core Room State
  const [room, setRoom] = useState<Room | null>(null);
  const [roomAttempt, setRoomAttempt] = useState(0);
  const [roomFailure, setRoomFailure] = useState<{ id: string; attempt: number; message: string }>();
  const [loadingMessages, setLoadingMessages] = useState<boolean>(true);
  const [language, setLanguage] = useState<string>("javascript");
  const sharedCode = useSharedCode(socket, roomId);
  const { code } = sharedCode;
  const [presence, setPresence] = useState<Collaborator[]>([]);

  // View state
  const [activeView, setActiveView] = useState<"editor" | "whiteboard">("editor");
  const [activePanel, setActivePanel] = useState<"chat" | "ai" | "members">("chat");
  const [panelOpen, setPanelOpen] = useState<boolean>(true);

  const [showProblem, setShowProblem] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [catalog, setCatalog] = useState<Pick<Problem, "id" | "title">[]>([]);
  const [submission, setSubmission] = useState<{ id: string; status: string; verdict?: string } | null>(null);
  const [sendingSubmission, setSendingSubmission] = useState(false);

  // Execution & Concurrency Lock State
  const [lockStatus, setLockStatus] = useState<ExecutionLockStatus>({ isLocked: false });
  const [running, setRunning] = useState<boolean>(false);
  const [customStdin, setCustomStdin] = useState<string>("");
  const [executionOutput, setExecutionOutput] = useState<{
    stdout?: string;
    stderr?: string;
    compileError?: string;
    exitCode?: number | null;
    runtime?: number;
    runner?: { userId: string; username: string };
  } | null>(null);
  const [consoleOpen, setConsoleOpen] = useState<boolean>(false);

  // Chat State
  const [messages, setMessages] = useState<Message[]>([]);
  const [chatInput, setChatInput] = useState<string>("");
  const chatScrollRef = useRef<HTMLDivElement | null>(null);


  // UI helpers
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [editorPrefs, setEditorPrefs] = useState<EditorPreferences>(getStoredPreferences());
  const [showPrefsModal, setShowPrefsModal] = useState<boolean>(false);
  const [pendingLanguageSwitch, setPendingLanguageSwitch] = useState<string | null>(null);
  const [pendingLeavePath, setPendingLeavePath] = useState<string | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
  const [deletingWorkspace, setDeletingWorkspace] = useState<boolean>(false);
  const [panelWidth, setPanelWidth] = useState<number>(() => {
    const saved = Number(localStorage.getItem("evermore_workspace_panel_width"));
    if (Number.isFinite(saved) && saved >= 280 && saved <= 560) return saved;
    return 384;
  });
  const [isResizingPanel, setIsResizingPanel] = useState<boolean>(false);
  const resizingPanelRef = useRef<boolean>(false);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!resizingPanelRef.current) return;
      const nextWidth = Math.min(560, Math.max(280, window.innerWidth - e.clientX));
      setPanelWidth(nextWidth);
      localStorage.setItem("evermore_workspace_panel_width", String(nextWidth));
    };
    const onUp = () => {
      if (!resizingPanelRef.current) return;
      resizingPanelRef.current = false;
      setIsResizingPanel(false);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, []);
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const decorationsRef = useRef<Map<string, string[]>>(new Map());


  const isOwner = Boolean(
    user &&
      room &&
      ((typeof room.creatorId === "string"
        ? room.creatorId === user.id
        : room.creatorId?.id === user.id || room.creatorId?._id === user.id) ||
        room.members?.some(
          (m) =>
            m.role === "OWNER" &&
            (typeof m.userId === "string"
              ? m.userId === user.id
              : m.userId?.id === user.id || m.userId?._id === user.id)
        ))
  );

  const handleConfirmDeleteWorkspace = async () => {
    const targetId = room?.id || roomId;
    if (!targetId || deletingWorkspace) return;
    setDeletingWorkspace(true);
    try {
      await apiRequest(`/api/rooms/${targetId}`, { method: "DELETE" });
      toast.success("Workspace deleted.");
      setShowDeleteModal(false);
      navigate("/collaborative");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to delete this workspace.");
    } finally {
      setDeletingWorkspace(false);
    }
  };

  useEffect(() => {
    if (!roomId || !userId) return;
    const controller = new AbortController();
    const { signal } = controller;
    const showError = (error: unknown) => {
      if (!signal.aborted) setRoomFailure({ id: roomId, attempt: roomAttempt, message: error instanceof Error ? error.message : "Could not open this workspace." });
    };

    if (/^[A-Z2-9]{6}$/i.test(roomId)) {
      void apiRequest<Room>("/api/rooms/join", { method: "POST", body: JSON.stringify({ roomCode: roomId }), signal })
        .then(result => { if (!signal.aborted) navigate("/workspace/" + result.id, { replace: true }); }, showError);
      return () => controller.abort();
    }

    void apiRequest<Room>(`/api/rooms/${roomId}`, { signal })
      .then((data) => {
        if (signal.aborted) return;
        setRoom(data);
        setLanguage(data.language || "javascript");
      }, showError);

    void apiRequest<Message[]>(`/api/messages/${roomId}/messages`, { signal })
      .then(messages => { if (!signal.aborted) setMessages(messages); })
      .catch(() => { if (!signal.aborted) toast.error("Chat history is unavailable."); })
      .finally(() => {
        if (!signal.aborted) setLoadingMessages(false);
      });
    return () => controller.abort();
  }, [roomId, userId, navigate, roomAttempt]);

  const assignedId = room?.problemId;
  useEffect(() => {
    if (!assignedId) return;
    let active = true;
    void apiRequest<Problem>("/api/problems/" + assignedId).then(value => { if (active) setProblem(value); })
      .catch(() => { if (active) toast.error("Could not load the workspace problem."); });
    return () => { active = false; };
  }, [assignedId]);

  useEffect(() => {
    if (!showProblem || !isOwner) return;
    void apiRequest<{ problems: Pick<Problem, "id" | "title">[] }>("/api/problems?limit=100")
      .then(result => setCatalog(result.problems))
      .catch(() => toast.error("Could not load the problem catalog."));
  }, [showProblem, isOwner]);

  const pendingSubmission = submission && ["QUEUED", "RUNNING"].includes(submission.status) ? submission.id : null;
  useEffect(() => {
    if (!pendingSubmission) return;
    let active = true;
    const timer = window.setInterval(() => {
      void apiRequest<{ id: string; status: string; verdict?: string }>("/api/submissions/" + pendingSubmission)
        .then(value => { if (active) setSubmission(value); }).catch(() => {});
    }, 1500);
    return () => { active = false; window.clearInterval(timer); };
  }, [pendingSubmission]);

  async function assignProblem(problemId: string) {
    try {
      setRoom(await apiRequest<Room>("/api/rooms/" + room?.id, {
        method: "PUT", body: JSON.stringify({ problemId: problemId || null }),
      }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not change the problem.");
    }
  }

  async function submitProblem() {
    if (!assignedId || sendingSubmission || pendingSubmission || !code.trim()) return;
    setSendingSubmission(true);
    try {
      setSubmission(await apiRequest("/api/submissions", {
        method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ problemId: assignedId, language, code }),
      }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not submit the solution.");
    } finally { setSendingSubmission(false); }
  }

  const syncCodeRef = useRef(sharedCode.synchronize);
  useEffect(() => { syncCodeRef.current = sharedCode.synchronize; }, [sharedCode.synchronize]);

  // 2. Real-time Socket.io Room Lifecycle
  useEffect(() => {
    if (!socket || !roomId || !userId || /^[A-Z2-9]{6}$/i.test(roomId)) return;

    const joinWorkspaceRoom = () => {
      socket.emit("workspace:join", { roomId }, (res: ActionReply & { room?: Room; codeState?: string; presence?: Collaborator[]; lockStatus?: ExecutionLockStatus }) => {
        if (res?.success) {
          if (res.room) {
            setRoom(res.room);
            if (res.room.language) setLanguage(res.room.language);
          }
          if (res.codeState) syncCodeRef.current(res.codeState);
          if (res.presence) setPresence(res.presence);
          if (res.lockStatus) setLockStatus(res.lockStatus);
        }
      });
    };

    if (socket.connected) joinWorkspaceRoom();
    socket.on("connect", joinWorkspaceRoom);

    socket.on("presence:update", (updatedList: Collaborator[]) => {
      setPresence(updatedList);
    });

    socket.on("workspace:lock_status", (status: ExecutionLockStatus) => {
      setLockStatus(status);
    });

    socket.on("workspace:execution_status", (status: ExecutionLockStatus) => {
      setLockStatus({
        isLocked: !!status.isLocked,
        holder: status.runner,
      });
      setRunning(status.state === "Running" || status.state === "Compiling");
      if (status.state === "Running" || status.state === "Compiling") {
        setConsoleOpen(true);
      }
    });

    socket.on("workspace:execution_result", (result: WorkspaceOutput) => {
      setRunning(false);
      setExecutionOutput(result);
      setConsoleOpen(true);
    });

    socket.on("workspace:problem_changed", ({ problemId }: { problemId?: string | null }) => {
      setRoom(previous => previous ? { ...previous, problemId } : previous);
    });
    socket.on("workspace:language_changed", (data: { language: string }) => setLanguage(data.language));

    socket.on("presence:cursor_update", (data: Collaborator) => {
      if (!editorRef.current || data.userId === userId) return;
      const editor = editorRef.current;
      const { userId: remoteUserId, username: remoteUsername, cursor } = data;
      if (!cursor || !cursor.lineNumber || !cursor.column) return;

      const newDecorations = [
        {
          range: {
            startLineNumber: cursor.lineNumber,
            startColumn: cursor.column,
            endLineNumber: cursor.lineNumber,
            endColumn: cursor.column + 1,
          },
          options: {
            className: `monaco-remote-cursor monaco-remote-cursor-${remoteUserId}`,
            hoverMessage: { value: `**${remoteUsername}**` },
          },
        },
      ];

      const oldDecs = decorationsRef.current.get(remoteUserId) || [];
      const applied = editor.deltaDecorations(oldDecs, newDecorations);
      decorationsRef.current.set(remoteUserId, applied);
    });

    socket.on("chat:message", (newMsg: Message) => {
      setMessages((prev) => [...prev, newMsg]);
    });

    socket.on("workspace:deleted", () => {
      toast.info("This workspace was deleted by its owner.");
      navigate("/collaborative");
    });

    return () => {
      socket.emit("workspace:leave", { roomId });
      socket.off("connect", joinWorkspaceRoom);
      socket.off("presence:update");
      socket.off("workspace:lock_status");
      socket.off("workspace:execution_status");
      socket.off("workspace:execution_result");
      socket.off("workspace:language_changed");
      socket.off("workspace:problem_changed");
      socket.off("presence:cursor_update");
      socket.off("chat:message");
      socket.off("workspace:deleted");
    };
  }, [socket, roomId, userId, navigate]);

  const [olderChat, setOlderChat] = useState(true);
  const [loadingOlderChat, setLoadingOlderChat] = useState(false);

  async function loadOlderChat() {
    if (!messages[0] || loadingOlderChat || !roomId) return;
    setLoadingOlderChat(true);
    try {
      const earlier = await apiRequest<Message[]>("/api/messages/" + roomId + "/messages?before=" + messages[0].id);
      setMessages(current => [...earlier, ...current]);
      setOlderChat(earlier.length === 50);
    } catch {
      toast.error("Could not load earlier messages.");
    } finally {
      setLoadingOlderChat(false);
    }
  }

  // Scroll chat on new messages
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, panelOpen, activePanel]);

  // Handle Language Switching (with accessible confirmation modal if code is modified)
  const applyLanguageSwitch = (newLang: string) => {
    const starter = COMMON_STARTER_CODES[newLang] || COMMON_STARTER_CODES.javascript || "";
    setLanguage(newLang);
    sharedCode.replaceCode(starter);

    socket?.emit("workspace:change_language", {
      roomId,
      language: newLang,
      forceReset: true,
    });
    setPendingLanguageSwitch(null);
  };

  const handleLanguageChange = (newLang: string) => {
    if (newLang === language) return;
    const isModified = code.trim() !== (COMMON_STARTER_CODES[language] || "").trim() && code.trim() !== "";
    if (isModified) {
      setPendingLanguageSwitch(newLang);
      return;
    }
    applyLanguageSwitch(newLang);
  };

  // Run Code directly via Piston
  const handleRunCode = () => {
    if (lockStatus.isLocked || running) return;
    if (!socket?.connected) {
      toast.error("The workspace connection was interrupted. Reconnect before running code.");
      return;
    }

    setRunning(true);
    setExecutionOutput(null);
    setConsoleOpen(true);

    socket.timeout(35_000).emit(
      "workspace:run_code",
      {
        roomId,
        code,
        language,
        stdin: customStdin,
      },
      (error: Error | null, res?: ActionReply) => {
        if (error || !res?.success) {
          setRunning(false);
          toast.error(error ? "The runner did not reply. Check the console or try again." : res?.message || "Could not run your code. Try again.");
        }
      },
    );
  };

  // Send Chat Message
  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !socket || !roomId) return;

    socket.emit("chat:send", {
      roomId,
      content: chatInput.trim(),
    });
    setChatInput("");
  };

  if (!user) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-[#0D0E12] text-[#F4F4F5] p-6">
        <div className="max-w-md w-full bg-[#181A20] border border-[#2C303A] rounded-3xl p-8 text-center space-y-6 shadow-2xl">
          <div className="flex justify-center">
            <BrandLogo variant="full" size="lg" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-[#F4F4F5]">Shared Workspace</h2>
            <p className="text-xs text-[#A1A1AA]">
              You've been invited to code together live. Sign in to enter this workspace.
            </p>
          </div>
          <button
            onClick={() => navigate(`/signin?redirect=/workspace/${roomId}`)}
            className="w-full py-3.5 bg-[#4776F5] hover:bg-[#3B63D9] text-[#F4F4F5] text-xs font-bold rounded-xl transition shadow-lg"
          >
            Sign In to Join Workspace
          </button>
        </div>
      </div>
    );
  }

  if (room?.id !== roomId) {
    const error = roomFailure?.id === roomId && roomFailure?.attempt === roomAttempt ? roomFailure.message : undefined;
    return error ? <main className="mx-auto max-w-xl space-y-4 p-6">
      <h1 className="text-xl font-semibold">Workspace unavailable</h1>
      <RequestFeedback label="Opening workspace…" error={error} retry={() => setRoomAttempt(value => value + 1)} />
      <button type="button" className="underline" onClick={() => navigate("/collaborative")}>Back to workspaces</button>
    </main> : <div aria-busy="true"><span className="sr-only" role="status">Opening workspace…</span><WorkspaceSkeleton /></div>;
  }

  return (
    <div className="flex flex-col h-screen w-screen bg-[#0D0E12] text-[#F4F4F5] overflow-hidden font-sans">
      {/* Top Header */}
      <header className="h-12 border-b border-[#2C303A] bg-[#101116] flex items-center justify-between px-3 sm:px-4 gap-3 z-20 shrink-0 select-none">
        {/* Left Group: Brand, Back, Workspace Name, Invite Code */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setPendingLeavePath("/")}
            aria-label="Evermore home"
            className="flex items-center hover:opacity-85 transition shrink-0"
          >
            <BrandLogo variant="mark" size="md" />
          </button>

          <button
            type="button"
            onClick={() => setPendingLeavePath("/collaborative")}
            aria-label="Back to workspaces"
            className="h-8 flex items-center gap-1.5 text-[#A1A1AA] hover:text-[#F4F4F5] text-xs font-medium px-2 hover:bg-[#1F222B] rounded-lg transition shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Workspaces</span>
          </button>

          <div className="h-4 w-px bg-[#2C303A] shrink-0 hidden sm:block" />

          <div className="flex items-center gap-2 min-w-0">
            <span className="hidden sm:inline font-medium text-[#F4F4F5] text-xs tracking-tight truncate max-w-[140px] lg:max-w-[220px]">
              {room?.name || "Workspace"}
            </span>
            <button
              type="button"
              onClick={() => {
                const targetCode = room?.roomCode || roomId;
                if (targetCode) {
                  const url = `${window.location.origin}/workspace/${targetCode}`;
                  navigator.clipboard.writeText(url);
                  setCopiedCode(true);
                  toast.success("Workspace link copied to clipboard!");
                  setTimeout(() => setCopiedCode(false), 2000);
                }
              }}
              aria-label="Copy workspace invite link"
              className="h-7 flex items-center gap-1.5 px-2 bg-[#181A20] hover:bg-[#1F222B] text-[11px] text-[#A1A1AA] font-mono rounded-md border border-[#2C303A] hover:border-[#4776F5]/40 transition shrink-0"
              title="Copy workspace invite link"
            >
              <span>{room?.roomCode || roomId?.slice(0, 6).toUpperCase()}</span>
              {copiedCode ? (
                <Check className="w-3 h-3 text-[#34D399]" />
              ) : (
                <Copy className="w-3 h-3 text-[#71717A]" />
              )}
            </button>
          </div>
        </div>

        {/* Center Mode Switcher */}
        <div className="flex items-center bg-[#0D0E12] p-0.5 rounded-lg border border-[#2C303A] gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveView("editor")}
            aria-label="Code Editor view"
            className={`h-7 flex items-center gap-1.5 px-2.5 sm:px-3 rounded-md text-xs font-medium transition ${
              activeView === "editor"
                ? "bg-[#242B50] text-[#F4F4F5]"
                : "text-[#A1A1AA] hover:text-[#F4F4F5]"
            }`}
          >
            <Code2 className={`w-3.5 h-3.5 ${activeView === "editor" ? "text-[#4776F5]" : ""}`} />
            <span className="hidden sm:inline">Editor</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView("whiteboard")}
            aria-label="Whiteboard view"
            className={`h-7 flex items-center gap-1.5 px-2.5 sm:px-3 rounded-md text-xs font-medium transition ${
              activeView === "whiteboard"
                ? "bg-[#242B50] text-[#F4F4F5]"
                : "text-[#A1A1AA] hover:text-[#F4F4F5]"
            }`}
          >
            <PenTool className={`w-3.5 h-3.5 ${activeView === "whiteboard" ? "text-[#4776F5]" : ""}`} />
            <span className="hidden sm:inline">Whiteboard</span>
          </button>
        </div>

        {/* Right Utility Group: Theme & Panel Switcher */}
        <div className="flex items-center gap-1 justify-end flex-1 min-w-0">
          {isOwner && (
            <button
              type="button"
              onClick={() => setShowDeleteModal(true)}
              aria-label="Delete workspace"
              title="Delete Workspace"
              className="h-8 w-8 flex items-center justify-center text-[#71717A] hover:text-[#F87171] hover:bg-[#F87171]/10 rounded-lg transition shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="h-8 w-8 flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F222B] rounded-lg transition shrink-0"
          >
            {theme === "dark" ? <Sun className="w-3.5 h-3.5 text-[#FBBF24]" /> : <Moon className="w-3.5 h-3.5 text-[#4776F5]" />}
          </button>

          <div className="h-4 w-px bg-[#2C303A] mx-1 shrink-0" />

          <button
            type="button"
            aria-label="Toggle chat panel"
            onClick={() => {
              if (panelOpen && activePanel === "chat") {
                setPanelOpen(false);
              } else {
                setActivePanel("chat");
                setPanelOpen(true);
              }
            }}
            className={`h-8 w-8 flex items-center justify-center rounded-lg text-xs transition shrink-0 ${
              panelOpen && activePanel === "chat"
                ? "bg-[#242B50] text-[#4776F5]"
                : "text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F222B]"
            }`}
            title="Chat"
          >
            <MessageSquare className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            aria-label="Toggle AI assistant panel"
            onClick={() => {
              if (panelOpen && activePanel === "ai") {
                setPanelOpen(false);
              } else {
                setActivePanel("ai");
                setPanelOpen(true);
              }
            }}
            className={`h-8 w-8 flex items-center justify-center rounded-lg text-xs transition shrink-0 ${
              panelOpen && activePanel === "ai"
                ? "bg-[#242B50] text-[#4776F5]"
                : "text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F222B]"
            }`}
            title="AI Assistant"
          >
            <Bot className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            aria-label="Toggle collaborators panel"
            onClick={() => {
              if (panelOpen && activePanel === "members") {
                setPanelOpen(false);
              } else {
                setActivePanel("members");
                setPanelOpen(true);
              }
            }}
            className={`h-8 flex items-center gap-1 px-2 rounded-lg text-xs font-medium transition shrink-0 ${
              panelOpen && activePanel === "members"
                ? "bg-[#242B50] text-[#4776F5]"
                : "text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F222B]"
            }`}
            title="Collaborators"
          >
            <Users className="w-3.5 h-3.5" />
            <span className="text-[11px] font-mono text-[#34D399]">{presence.length}</span>
          </button>
        </div>
      </header>
      <TopProgressBar active={running} color="violet" />

      {/* Concurrency Lock Banner */}
      {lockStatus.isLocked && lockStatus.holder && lockStatus.holder.userId !== user?.id && (
        <div className="bg-[#FBBF24]/10 border-b border-[#FBBF24]/30 px-4 py-1.5 flex items-center justify-between text-xs text-[#FBBF24]">
          <div className="flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#FBBF24]" />
            <span>
              <strong>{lockStatus.holder.username}</strong> is currently executing code. Run is disabled until finished.
            </span>
          </div>
        </div>
      )}

      {/* Main Workspace Body */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left Area: Either Code Editor or Whiteboard */}
        <div className="flex-1 flex flex-col min-w-0 bg-[#111318] relative">
          {activeView === "editor" ? (
            <div className="flex-1 flex flex-col relative min-h-0">
              {/* Clean Editor Sub-Toolbar */}
              <div className="h-11 px-3 sm:px-4 bg-[#101116] border-b border-[#2C303A] flex items-center justify-between gap-2 shrink-0 select-none">
                <div className="flex items-center gap-2">
                  <CustomLanguageSelect
                    value={language}
                    onChange={handleLanguageChange}
                    options={SUPPORTED_LANGUAGES.map((l) => ({
                      id: l.id,
                      label: l.label,
                      monacoLang: l.monaco,
                    }))}
                  />

                  <button
                    type="button"
                    onClick={() => setShowPrefsModal(true)}
                    className="h-8 flex items-center gap-1.5 px-2.5 text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F222B] rounded-lg text-xs font-medium transition"
                    title="Editor Preferences"
                  >
                    <Sliders className="w-3.5 h-3.5 text-[#4776F5]" />
                    <span className="hidden sm:inline">Preferences</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button type="button" className="px-2 text-xs" aria-expanded={showProblem} onClick={() => setShowProblem(!showProblem)}>Problem</button>
                  {assignedId && <button type="button" className="rounded bg-[#4776F5] px-3 py-1.5 text-xs text-white"
                    disabled={sendingSubmission || Boolean(pendingSubmission)} onClick={() => void submitProblem()}>
                      {sendingSubmission ? <LoadingLabel>Submitting…</LoadingLabel> : pendingSubmission ? <LoadingLabel>Judging…</LoadingLabel> : "Submit"}
                    </button>}
                  <button
                    type="button"
                    onClick={handleRunCode}
                    disabled={lockStatus.isLocked || running}
                    className={`h-8 flex items-center gap-1.5 px-3.5 rounded-lg text-xs font-semibold transition ${
                      lockStatus.isLocked || running
                        ? "bg-[#1F222B] text-[#71717A] cursor-not-allowed opacity-60"
                        : "bg-[#34D399] hover:bg-[#10B981] text-[#0D0E12]"
                    }`}
                  >
                    {running ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Running...</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Run</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {(showProblem || submission) && <section className="max-h-52 space-y-2 overflow-y-auto border-b border-[#2C303A] p-3 text-sm">
                {showProblem && <>
                  {isOwner && <label>Choose a problem <select className="ml-2 max-w-[65vw] rounded border border-[#2C303A] p-1"
                    value={assignedId ?? ""} onChange={event => void assignProblem(event.target.value)}>
                    <option value="">Scratchpad</option>
                    {catalog.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
                  </select></label>}
                  {assignedId && problem?.id === assignedId && <>
                    <h2 className="font-semibold">{problem.title}</h2>
                    <p className="whitespace-pre-wrap">{problem.description}</p>
                    <button type="button" className="text-[#7397FA] underline" onClick={() => {
                      if (window.confirm("Replace the shared editor with the starter code?")) sharedCode.replaceCode(problem.starterCode?.[language] ?? "");
                    }}>Load starter code</button>
                  </>}
                </>}
                {submission && <p role="status">{(submission.verdict || submission.status).toLowerCase().replaceAll("_", " ")}</p>}
              </section>}
              {/* Code Editor */}
              <div className="flex-1 min-h-0 relative">
                <Editor
                  height="100%"
                  language={SUPPORTED_LANGUAGES.find((l) => l.id === language)?.monaco || "javascript"}
                  value={code}
                  theme={resolveEditorTheme(editorPrefs.theme, theme)}
                  loading={
                    <div className="h-full w-full flex flex-col items-center justify-center bg-[#111318] text-[#A1A1AA] text-xs gap-2">
                      <Loader2 className="w-5 h-5 animate-spin text-[#4776F5]" />
                      <span className="font-mono">Loading code editor...</span>
                    </div>
                  }
                  beforeMount={(monaco: Monaco) => {
                    registerAllEditorThemes(monaco);
                  }}
                  onMount={(editor) => {
                    editorRef.current = editor;
                    editor.onDidChangeCursorPosition((e) => {
                      socket?.emit("presence:cursor", {
                        roomId,
                        cursor: {
                          lineNumber: e.position.lineNumber,
                          column: e.position.column,
                        },
                      });
                    });
                  }}
                  onChange={(value, event) => sharedCode.applyEditorChange(value ?? "", event.changes)}
                  options={{
                    readOnly: !sharedCode.ready,
                    fontSize: editorPrefs.fontSize,
                    lineNumbers: editorPrefs.lineNumbers ? "on" : "off",
                    minimap: { enabled: editorPrefs.minimap },
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                    tabSize: editorPrefs.tabSize,
                    wordWrap: editorPrefs.wordWrap,
                    padding: { top: 12, bottom: 12 },
                    fontFamily: "'JetBrains Mono', Consolas, 'Courier New', monospace",
                  }}
                />
              </div>

              {/* Bottom Execution Console Drawer */}
              <div
                className={`border-t border-[#2C303A] bg-[#101116] transition-all duration-200 flex flex-col shrink-0 ${
                  consoleOpen ? "h-64" : "h-8"
                }`}
              >
                {/* Console Bar Header */}
                <div
                  onClick={() => setConsoleOpen(!consoleOpen)}
                  className="h-8 px-4 bg-[#181A20] border-b border-[#2C303A] flex items-center justify-between cursor-pointer select-none text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#F4F4F5] text-xs">Output Console</span>
                    {executionOutput?.runtime !== undefined && (
                      <span className="text-[11px] text-[#4776F5] font-mono">
                        ({executionOutput.runtime}ms)
                      </span>
                    )}
                    {executionOutput?.exitCode !== undefined && (
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                          executionOutput.exitCode === 0
                            ? "bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/40"
                            : "bg-[#F87171]/15 text-[#F87171] border border-[#F87171]/40"
                        }`}
                      >
                        Exit: {executionOutput.exitCode}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-[#A1A1AA] hover:text-[#F4F4F5] transition">
                    <span className="text-[11px]">{consoleOpen ? "Collapse" : "Expand"}</span>
                    <svg
                      className={`w-3.5 h-3.5 transform transition-transform ${consoleOpen ? "rotate-180" : ""}`}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </div>
                </div>

                {/* Console Content */}
                {consoleOpen && (
                  <div className="flex-1 flex flex-col min-h-0 p-3 overflow-hidden bg-[#101116]">
                    {/* Custom Input bar */}
                    <div className="mb-2 flex items-center gap-2 shrink-0">
                      <span className="text-[10px] font-semibold text-[#A1A1AA] uppercase tracking-wider">Custom Input:</span>
                      <input
                        type="text"
                        value={customStdin}
                        onChange={(e) => setCustomStdin(e.target.value)}
                        placeholder="Provide test input for your program (optional)..."
                        className="flex-1 bg-[#111318] text-xs px-2.5 py-1 rounded-md border border-[#2C303A] text-[#F4F4F5] outline-none focus:border-[#4776F5] font-mono transition"
                      />
                    </div>

                    {/* Output Area */}
                    <div className="flex-1 bg-[#111318] rounded-md border border-[#2C303A] p-3 overflow-auto font-mono text-xs">
                      {running ? (
                        <div className="flex items-center gap-2 text-[#A1A1AA]">
                          <Loader2 className="w-4 h-4 animate-spin text-[#4776F5]" />
                          <span>Running your code...</span>
                        </div>
                      ) : executionOutput ? (
                        <div className="space-y-2">
                          {executionOutput.compileError && (
                            <div className="text-[#F87171] whitespace-pre-wrap">
                              <div className="font-bold mb-1">Compilation Error:</div>
                              {executionOutput.compileError}
                            </div>
                          )}
                          {executionOutput.stderr && (
                            <div className="text-[#FBBF24] whitespace-pre-wrap">
                              <div className="font-bold mb-1">Standard Error:</div>
                              {executionOutput.stderr}
                            </div>
                          )}
                          {executionOutput.stdout ? (
                            <div className="text-[#F4F4F5] whitespace-pre-wrap">
                              {executionOutput.stdout}
                            </div>
                          ) : (
                            !executionOutput.compileError && !executionOutput.stderr && (
                              <div className="text-[#71717A] italic">Finished running with no output.</div>
                            )
                          )}
                        </div>
                      ) : (
                        <div className="text-[#71717A] italic">
                          Click "Run" above to test your code and view output here.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Whiteboard View */
            <div className="flex-1 w-full h-full relative">
              <Suspense fallback={<div className="p-4"><LoadingLabel>Loading whiteboard…</LoadingLabel></div>}>
              <Whiteboard
                roomId={room?.id || roomId || ""}
              />
              </Suspense>
            </div>
          )}
        </div>

        {/* Right Collapsible Panel: Chat / AI / Members */}
        {panelOpen && (
          <>
            <div
              aria-hidden="true"
              onClick={() => setPanelOpen(false)}
              className="fixed inset-0 top-14 bg-black/50 backdrop-blur-xs z-20 md:hidden"
            />
            <div
              title="Drag to resize panel (double-click to reset)"
              role="separator"
              tabIndex={0}
              aria-label="Resize workspace tools"
              aria-orientation="vertical"
              aria-valuemin={280}
              aria-valuemax={560}
              aria-valuenow={panelWidth}
              onKeyDown={event => {
                if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                event.preventDefault();
                const width = Math.max(280, Math.min(560, panelWidth + (event.key === "ArrowLeft" ? 16 : -16)));
                setPanelWidth(width);
                localStorage.setItem("evermore_workspace_panel_width", String(width));
              }}
              onPointerDown={(e) => {
                e.preventDefault();
                resizingPanelRef.current = true;
                setIsResizingPanel(true);
                document.body.style.cursor = "col-resize";
                document.body.style.userSelect = "none";
              }}
              onDoubleClick={() => {
                setPanelWidth(384);
                localStorage.setItem("evermore_workspace_panel_width", "384");
              }}
              className="hidden md:flex w-1.5 cursor-col-resize items-center justify-center bg-transparent hover:bg-[#4776F5]/40 transition-colors shrink-0 z-20"
            >
              <div className={`w-0.5 h-full ${isResizingPanel ? "bg-[#4776F5]" : "bg-[#2C303A]"}`} />
            </div>
            <aside
              style={{ "--panel-w": `${panelWidth}px`  } as React.CSSProperties}
              className="fixed inset-y-14 bottom-0 right-0 w-full sm:w-80 md:static md:w-[var(--panel-w)] bg-[#181A20] flex flex-col shrink-0 z-30 md:z-10 border-l md:border-l-0 border-[#2C303A]"
            >
            {/* Panel Tabs Header */}
            <div className="h-10 border-b border-[#2C303A] flex items-center justify-between px-3 bg-[#101116] shrink-0">
              <div className="flex items-center bg-[#0D0E12] p-0.5 rounded-lg border border-[#2C303A] gap-0.5">
                <button
                  onClick={() => setActivePanel("chat")}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition ${
                    activePanel === "chat"
                      ? "bg-[#242B50] text-[#F4F4F5] shadow-sm"
                      : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                  }`}
                >
                  Chat
                </button>
                <button
                  onClick={() => setActivePanel("ai")}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition ${
                    activePanel === "ai"
                      ? "bg-[#242B50] text-[#F4F4F5] shadow-sm"
                      : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                  }`}
                >
                  AI Assistant
                </button>
                <button
                  onClick={() => setActivePanel("members")}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition ${
                    activePanel === "members"
                      ? "bg-[#242B50] text-[#F4F4F5] shadow-sm"
                      : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                  }`}
                >
                  Members ({presence.length})
                </button>
              </div>

              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                aria-label="Close side panel"
                className="text-[#A1A1AA] hover:text-[#F4F4F5] p-1 rounded-md hover:bg-[#1F222B] transition"
                title="Close panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Panel Content */}
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#181A20]">
              {activePanel === "chat" && (
                <div className="flex-1 flex flex-col min-h-0">
                  <div ref={chatScrollRef} className="flex-1 p-3 overflow-y-auto space-y-2.5">
                    {loadingMessages && messages.length === 0 ? (
                      <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-[#A1A1AA]">
                        <Loader2 className="w-4 h-4 animate-spin text-[#4776F5]" />
                        <span>Loading chat history...</span>
                      </div>
                    ) : messages.length === 0 ? (
                      <div className="text-center text-xs text-[#71717A] py-10">
                        No messages yet. Say hello to your collaborators!
                      </div>
                    ) : (
                      <>
                        {olderChat && messages.length >= 50 &&
                          <button className="mb-2 text-xs text-[#7397FA] underline" onClick={() => void loadOlderChat()} disabled={loadingOlderChat}>
                            {loadingOlderChat ? "Loading…" : "Load earlier messages"}
                          </button>}
                        {messages.map((m, idx) => {
                        const isSelf = m.senderId === user?.id;
                        return (
                          <div
                            key={m.id || idx}
                            className={`flex flex-col ${isSelf ? "items-end" : "items-start"}`}
                          >
                            <span className="text-[10px] text-[#71717A] mb-0.5 px-1 font-medium">
                              {isSelf ? "You" : m.senderName || "Collaborator"}
                            </span>
                            <div
                              className={`max-w-[85%] px-3 py-2 rounded-xl text-xs leading-relaxed ${
                                isSelf
                                  ? "bg-[#4776F5] text-[#F4F4F5] font-medium rounded-br-sm shadow-sm"
                                  : "bg-[#1F222B] border border-[#2C303A] text-[#F4F4F5] rounded-bl-sm"
                              }`}
                            >
                              {m.content}
                            </div>
                          </div>
                        );
                      })}</>
                    )}
                  </div>

                  <form onSubmit={handleSendMessage} className="p-3 border-t border-[#2C303A] flex gap-2 bg-[#101116]">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Type a message..."
                      className="flex-1 bg-[#0D0E12] border border-[#2C303A] rounded-lg px-3 py-2 text-xs text-[#F4F4F5] placeholder-[#71717A] outline-none focus:border-[#4776F5] transition"
                    />
                    <button
                      type="submit"
                      disabled={!chatInput.trim()}
                      className="px-3.5 py-2 bg-[#4776F5] hover:bg-[#3B63D9] disabled:opacity-40 text-[#F4F4F5] rounded-lg text-xs font-semibold shadow-sm transition"
                    >
                      Send
                    </button>
                  </form>
                </div>
              )}

              {activePanel === "ai" && roomId && <CodingAssistant key={roomId}
                endpoint={"/api/ai/workspaces/" + roomId} code={code} language={language} />}

              {activePanel === "members" && (
                <div className="p-3 space-y-2">
                  <span className="text-[10px] font-bold text-[#71717A] uppercase tracking-wider">
                    Online Collaborators ({presence.length})
                  </span>
                  <div className="space-y-1.5">
                    {presence.map((p, idx) => (
                      <div
                        key={p.userId || idx}
                        className="flex items-center gap-2.5 p-2 rounded-lg bg-[#101116] border border-[#2C303A]"
                      >
                        <div className="relative shrink-0">
                          <UserAvatar
                            src={p.avatarUrl}
                            username={p.username}
                            className="h-6 w-6 rounded-md bg-[#1F222B] text-[#4776F5] text-[10px] font-bold flex items-center justify-center overflow-hidden"
                          />
                          <span
                            className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#101116]"
                            style={{ backgroundColor: p.color || "#34D399" }}
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-medium text-[#F4F4F5] truncate">
                            {p.username} {p.userId === user?.id && "(You)"}
                          </div>
                        </div>
                        <span className="text-[10px] text-[#34D399] font-mono">Active</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </aside>
          </>
        )}
      </div>

      {/* Language Switch Confirmation Modal */}
      <Modal
        isOpen={Boolean(pendingLanguageSwitch)}
        onClose={() => setPendingLanguageSwitch(null)}
        ariaLabel="Confirm language switch"
        maxWidthClass="max-w-sm"
      >
        <div className="bg-[#181A20] border border-[#2C303A] rounded-xl p-5 w-full shadow-2xl space-y-4">
          <div className="flex items-center gap-3 text-[#FBBF24]">
            <div className="h-9 w-9 rounded-lg bg-[#FBBF24]/10 border border-[#FBBF24]/30 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#F4F4F5]">
                Switch to {pendingLanguageSwitch?.toUpperCase()}?
              </h3>
              <p className="text-[11px] text-[#A1A1AA]">Starter template will replace current editor code</p>
            </div>
          </div>

          <p className="text-xs text-[#A1A1AA] leading-relaxed">
            Switching languages loads the standard {pendingLanguageSwitch?.toUpperCase()} starter template for everyone in this workspace.
          </p>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setPendingLanguageSwitch(null)}
              className="px-3.5 py-1.5 bg-[#1F222B] hover:bg-[#2C303A] text-[#F4F4F5] text-xs font-medium rounded-lg border border-[#2C303A] transition"
            >
              Keep Current Code
            </button>
            <button
              type="button"
              onClick={() => pendingLanguageSwitch && applyLanguageSwitch(pendingLanguageSwitch)}
              className="px-3.5 py-1.5 bg-[#4776F5] hover:bg-[#3B63D9] text-[#F4F4F5] text-xs font-semibold rounded-lg transition"
            >
              Switch & Load Starter
            </button>
          </div>
        </div>
      </Modal>

      {/* Leave Session Confirmation Modal */}
      <Modal
        isOpen={Boolean(pendingLeavePath)}
        onClose={() => setPendingLeavePath(null)}
        ariaLabel="Leave workspace session"
        maxWidthClass="max-w-sm"
      >
        <div className="bg-[#181A20] border border-[#2C303A] rounded-xl p-5 w-full shadow-2xl space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-[#242B50] border border-[#4776F5]/30 flex items-center justify-center text-[#4776F5] shrink-0">
              <LogOut className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#F4F4F5]">
                Leave Workspace?
              </h3>
              <p className="text-[11px] text-[#A1A1AA]">
                You are about to exit this live session
              </p>
            </div>
          </div>

          <p className="text-xs text-[#A1A1AA] leading-relaxed">
            Leaving disconnects you from the active collaborative session. Your latest code and whiteboard changes stay saved in the workspace.
          </p>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setPendingLeavePath(null)}
              className="px-3.5 py-1.5 bg-[#1F222B] hover:bg-[#2C303A] text-[#F4F4F5] text-xs font-medium rounded-lg border border-[#2C303A] transition"
            >
              Stay in Session
            </button>
            <button
              type="button"
              onClick={() => {
                const target = pendingLeavePath;
                setPendingLeavePath(null);
                if (target) navigate(target);
              }}
              className="px-3.5 py-1.5 bg-[#4776F5] hover:bg-[#3B63D9] text-[#F4F4F5] text-xs font-semibold rounded-lg transition"
            >
              Leave Workspace
            </button>
          </div>
        </div>
      </Modal>

      {/* Delete Workspace Confirmation Modal */}
      <Modal
        isOpen={showDeleteModal}
        onClose={() => !deletingWorkspace && setShowDeleteModal(false)}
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
                Delete &ldquo;{room?.name || "Workspace"}&rdquo;?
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
              disabled={deletingWorkspace}
              onClick={() => setShowDeleteModal(false)}
              className="px-3.5 py-1.5 bg-[#1F222B] hover:bg-[#2C303A] text-[#F4F4F5] text-xs font-medium rounded-lg border border-[#2C303A] transition disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deletingWorkspace}
              onClick={handleConfirmDeleteWorkspace}
              className="px-3.5 py-1.5 bg-[#F87171] hover:bg-[#EF4444] text-[#0D0E12] text-xs font-semibold rounded-lg transition flex items-center gap-1.5 disabled:opacity-50"
            >
              {deletingWorkspace && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Delete Workspace
            </button>
          </div>
        </div>
      </Modal>

      {/* Editor Preferences Modal */}
      <EditorPreferencesModal
        isOpen={showPrefsModal}
        onClose={() => setShowPrefsModal(false)}
        preferences={editorPrefs}
        onPreferencesChange={setEditorPrefs}
      />
    </div>
  );
};
