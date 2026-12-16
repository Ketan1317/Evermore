import { useDrafts } from "../utils/useDrafts";
import React, { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Editor, { type Monaco } from "../components/CodeEditor";
import { useAuth } from "../context/auth-context";
import { useSocket } from "../context/socket-context";
import { useTheme } from "../context/theme-context";
import { apiRequest } from "../api/client";
import type { ActionReply, Battle, TestCaseResult } from "../types/index.js";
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
import { BattleArenaSkeleton, Skeleton, TopProgressBar } from "../components/Skeleton";
import {
  Sliders,
  Trophy,
  Play,
  Send,
  Loader2,
  Swords,
  Clock,
  Coins,
  Flag,
  AlertTriangle,
  Lock,
  ArrowLeft,
  Sun,
  Moon,
  Check,
  Copy,
  FileCode2,
  BookOpen,
} from "lucide-react";
import { CustomLanguageSelect } from "../components/CustomLanguageSelect";
import { toast } from "sonner";

const SUPPORTED_LANGUAGES = [
  { id: "python", label: "Python", monaco: "python" },
  { id: "java", label: "Java", monaco: "java" },
  { id: "cpp", label: "C++", monaco: "cpp" },
  { id: "javascript", label: "JavaScript", monaco: "javascript" },
  { id: "typescript", label: "TypeScript", monaco: "typescript" },
  { id: "c", label: "C", monaco: "c" },
  { id: "go", label: "Go", monaco: "go" },
];

export function BattlePage() {
  const { battleId } = useParams<{ battleId: string }>();
  return <BattleArena key={battleId} />;
}

const BattleArena: React.FC = () => {
  const { battleId } = useParams<{ battleId: string }>();
  const { user, refreshUser } = useAuth();
  const { socket } = useSocket();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [battle, setBattle] = useState<Battle | null>(null);
  const problem = battle?.problem ?? null;
  const [loadingBattle, setLoadingBattle] = useState<boolean>(true);
  const [forfeiting, setForfeiting] = useState<boolean>(false);
  const [mobilePane, setMobilePane] = useState<"problem" | "editor">("problem");

  const [language, setLanguage] = useState<string>("python");
  const [drafts, setDrafts] = useDrafts("evermore:battle-draft:" + user?.id + ":" + battleId);
  const code = drafts[language] ?? problem?.starterCode?.[language] ?? "";
  const setCode = (value: string) => setDrafts(previous => ({ ...previous, [language]: value }));

  // Testing & Submission State
  const [customInput, setCustomInput] = useState("");
  const [runningTests, setRunningTests] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submissionId, setSubmissionId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    status: string;
    runtime: number;
    passedCount: number;
    totalRunCount: number;
    totalTestCaseCount: number;
    compileError?: string;
    runtimeError?: string;
    testCases: TestCaseResult[];
  } | null>(null);

  const [submitResult, setSubmitResult] = useState<{
    status: string;
    runtime: number;
    passedCount: number;
    totalCount: number;
    compileError?: string;
    error?: string;
    isWinner?: boolean;
    potWon?: number;
  } | null>(null);

  const [selectedCaseTab, setSelectedCaseTab] = useState<number>(0);
  const [bottomTab, setBottomTab] = useState<"testcase" | "result">("testcase");

  // Timer & Alerts
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [opponentProgress, setOpponentProgress] = useState<string>("");
  const [winnerNotice, setWinnerNotice] = useState<string | null>(null);
  const [winnerModalData, setWinnerModalData] = useState<{
    winnerId: string;
    isWinner: boolean;
    potWon: number;
    reason: string;
    message: string;
  } | null>(null);
  const [timeExpiredNotice, setTimeExpiredNotice] = useState<boolean>(false);
  const [showForfeitModal, setShowForfeitModal] = useState<boolean>(false);
  const [pendingExitRoute, setPendingExitRoute] = useState<string>("/battles");
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [cancellingLobby, setCancellingLobby] = useState<boolean>(false);
  const cancellingLobbyRef = useRef<boolean>(false);
  const [joiningBattle, setJoiningBattle] = useState<boolean>(false);
  const [editorPrefs, setEditorPrefs] = useState<EditorPreferences>(getStoredPreferences());
  const [showPrefsModal, setShowPrefsModal] = useState<boolean>(false);
  const [splitPct, setSplitPct] = useState<number>(() => {
    const saved = Number(localStorage.getItem("evermore_battle_split_pct"));
    if (Number.isFinite(saved) && saved >= 30 && saved <= 70) return saved;
    return 50;
  });
  const [isResizingSplit, setIsResizingSplit] = useState<boolean>(false);
  const resizingSplitRef = useRef<boolean>(false);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!resizingSplitRef.current || !splitContainerRef.current) return;
      const rect = splitContainerRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const rawPct = ((e.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.min(70, Math.max(30, Math.round(rawPct * 10) / 10));
      setSplitPct(clamped);
      localStorage.setItem("evermore_battle_split_pct", String(clamped));
    };
    const onUp = () => {
      if (!resizingSplitRef.current) return;
      resizingSplitRef.current = false;
      setIsResizingSplit(false);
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

  const startedAt = battle?.startedAt;
  const running = battle?.status === "RUNNING";
  const duration = battle?.timeLimitSeconds ?? 900;
  useEffect(() => {
    if (!running || !startedAt) return;
    const endTime = new Date(startedAt).getTime() + duration * 1000;
    const timer = window.setInterval(() => {
      setTimeLeft(Math.max(0, Math.ceil((endTime - Date.now()) / 1000)));
    }, 250);
    return () => window.clearInterval(timer);
  }, [running, startedAt, duration]);

  useEffect(() => {
    if (!battleId) return;
    let active = true;
    void apiRequest<Battle>("/api/battles/" + battleId).then(
      battle => { if (active) setBattle(battle); },
      () => { if (active) toast.error("Could not load this battle."); },
    ).finally(() => { if (active) setLoadingBattle(false); });
    return () => { active = false; };
  }, [battleId]);

  useEffect(() => {
    if (!submissionId) return;
    let active = true;
    const timer = window.setInterval(() => {
      void apiRequest<{ status: string; verdict?: string; executionTime?: number; passedCount?: number; testCount?: number }>(
        "/api/submissions/" + submissionId,
      ).then(result => {
        if (!active || !["COMPLETED", "FAILED"].includes(result.status)) return;
        setSubmitResult({ status: result.verdict ?? "INTERNAL_ERROR", runtime: result.executionTime ?? 0,
          passedCount: result.passedCount ?? 0, totalCount: result.testCount ?? 0 });
        setSubmissionId(null);
        setSubmitting(false);
        setBottomTab("result");
      }).catch(() => {});
    }, 1500);
    return () => { active = false; window.clearInterval(timer); };
  }, [submissionId]);

  // 5. Socket Battle handlers
  useEffect(() => {
    if (!socket || !battleId) return;

    function join() {
      socket?.emit("battle:join", { battleId }, (result: ActionReply & { battle?: Battle }) => {
        if (result.success && result.battle) setBattle(result.battle);
      });
    }
    if (socket.connected) join();
    socket.on("connect", join);

    socket.on("battle:state", (battleState: Battle) => {
      setBattle(battleState);

    });

    socket.on("battle:started", (data: { battle: Battle }) => {
      const startedBattle = data.battle;
      setBattle(startedBattle);

    });

    socket.on("battle:player_progress", (data: { userId: string; username: string; passedCount: number; totalRunCount: number; status: string }) => {
      if (data.userId !== user?.id) {
        setOpponentProgress(
          `${data.username} ran tests: ${data.passedCount}/${data.totalRunCount} passed (${data.status})`,
        );
      }
    });

    socket.on("battle:player_submission", (data: { userId: string; username: string; passedCount: number; totalCount: number; verdict: string }) => {
      if (data.userId !== user?.id) {
        setOpponentProgress(
          `${data.username} submitted: ${data.passedCount}/${data.totalCount} passed (${data.verdict})`,
        );
      }
    });

    socket.on("battle:test_result", (result: NonNullable<typeof testResult>) => {
      setRunningTests(false);
      setTestResult(result);
      setBottomTab("result");
    });

    socket.on("battle:submit_result", (result: NonNullable<typeof submitResult>) => {
      setSubmissionId(null);
      setSubmitting(false);
      setSubmitResult(result);
      setBottomTab("result");
    });

    socket.on("battle:winner", (data: { winnerId: string; potWon?: number; reason?: string }) => {
      const isWinner = data.winnerId === user?.id;
      const isOpponentLeft = data.reason === "OPPONENT_FORFEIT" || data.reason === "OPPONENT_LEFT";
      const victoryMsg = isOpponentLeft
        ? "Your opponent forfeited. You win the match."
        : "Victory! Your solution passed every test case.";
      const lossMsg = isOpponentLeft
        ? "You left or forfeited the match."
        : "Your opponent solved the challenge first.";

      const displayMessage = isWinner ? victoryMsg : lossMsg;

      setWinnerNotice(
        isWinner
          ? `${victoryMsg} (+${data.potWon ?? (battle?.stakeAmount ?? 0) * 2} coins)`
          : `Match ended: ${lossMsg}`,
      );

      setWinnerModalData({
        winnerId: data.winnerId,
        isWinner,
        potWon: data.potWon ?? (battle?.stakeAmount ?? 0) * 2,
        reason: data.reason || "ACCEPTED",
        message: displayMessage,
      });

      if (isWinner) {
        toast.success(victoryMsg);
      }
      setBattle((prev) => (prev ? { ...prev, status: "COMPLETED", winnerId: data.winnerId } : null));
    });

    socket.on("battle:ended", (data: { reason?: string }) => {
      if (data.reason === "TIME_EXPIRED") {
        setTimeExpiredNotice(true);
      }
      setBattle((prev) => (prev ? { ...prev, status: "COMPLETED" } : null));
    });

    socket.on("battle:cancelled", (data: { message?: string }) => {
      if (cancellingLobbyRef.current) return;
      toast.info(data.message || "Waiting match closed. Your stake has been refunded.");
      refreshUser?.();
      navigate("/battles");
    });

    return () => {
      socket.off("connect", join);
      socket.off("battle:state");
      socket.off("battle:started");
      socket.off("battle:player_progress");
      socket.off("battle:player_submission");
      socket.off("battle:test_result");
      socket.off("battle:submit_result");
      socket.off("battle:winner");
      socket.off("battle:ended");
      socket.off("battle:cancelled");
    };
  }, [socket, battleId, user?.id, battle?.stakeAmount, refreshUser, navigate]);

  // Run Test Cases
  const handleRunTests = () => {
    if (!socket || !battleId || !problem || runningTests || submitting || battle?.status !== "RUNNING") return;
    if (!socket.connected) { toast.error("Reconnect to the match before running tests."); return; }

    setRunningTests(true);
    setBottomTab("result");

    socket.timeout(175_000).emit(
      "battle:run_tests",
      {
        battleId,
        code,
        language,
        customInput: customInput || undefined,
      },
      (error: Error | null, res?: ActionReply) => {
        setRunningTests(false);
        if (error || !res?.success) {
          toast.error(error ? "The runner did not reply. Check the results or try again." : res?.message || res?.error || "Could not run tests. Try again.");
        }
      },
    );
  };

  // Submit Code
  const handleSubmitCode = () => {
    if (!socket || !battleId || !problem || submitting || runningTests || battle?.status !== "RUNNING") return;
    if (!socket.connected) { toast.error("Reconnect to the match before submitting."); return; }

    setSubmitting(true);
    setBottomTab("result");

    socket.timeout(15_000).emit(
      "battle:submit",
      {
        battleId,
        code,
        language,
        requestKey: crypto.randomUUID(),
      },
      (error: Error | null, res?: ActionReply & { submissionId?: string }) => {
        if (!error && res?.success && res.submissionId) {
          setSubmissionId(res.submissionId);
        } else {
          setSubmitting(false);
          toast.error(error ? "Could not confirm your submission. Check the match before submitting again." : res?.message || res?.error || "Could not submit your solution. Try again.");
        }
      },
    );
  };

  // Navigation interceptor with forfeit warning or waiting lobby cleanup
  const cancelAndDeleteWaitingLobby = async (targetRoute: string = "/battles") => {
    if (!battleId || cancellingLobbyRef.current) {
      navigate(targetRoute);
      return;
    }
    cancellingLobbyRef.current = true;
    setCancellingLobby(true);
    try {
      if (socket) {
        await new Promise<void>((resolve) => {
          socket.emit("battle:cancel_waiting", { battleId }, (res: ActionReply & { battle?: Battle; submissionId?: string }) => {
            if (res?.success) {
              toast.success("Waiting match closed. Your stake has been refunded.");
            }
            resolve();
          });
          setTimeout(resolve, 1500);
        });
      } else {
        await apiRequest(`/api/battles/${battleId}/cancel`, { method: "POST" });
        toast.success("Waiting match closed. Your stake has been refunded.");
      }
      if (refreshUser) await refreshUser();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't close the waiting match cleanly.");
    } finally {
      setCancellingLobby(false);
      navigate(targetRoute);
    }
  };

  const handleBackToArena = async (targetRoute: string = "/battles") => {
    if (battle?.status === "RUNNING") {
      setPendingExitRoute(targetRoute);
      setShowForfeitModal(true);
    } else if (battle?.status === "WAITING" && isHost) {
      await cancelAndDeleteWaitingLobby(targetRoute);
    } else {
      navigate(targetRoute);
    }
  };

  const confirmForfeitAndLeave = () => {
    if (forfeiting) return;
    setForfeiting(true);
    const destination = pendingExitRoute || "/battles";
    if (socket && battleId) {
      socket.timeout(6000).emit("battle:forfeit", { battleId }, (error: Error | null, result?: ActionReply) => {
        setForfeiting(false);
        if (error || !result?.success) {
          toast.error(result?.error || "Could not forfeit. Your battle is still active.");
          return;
        }
        setShowForfeitModal(false);
        navigate(destination);
      });
    } else {
      setShowForfeitModal(false);
      setForfeiting(false);
      navigate(destination);
    }
  };

  const handleCancelWaitingLobby = async () => {
    await cancelAndDeleteWaitingLobby("/battles");
  };

  const copyBattleLink = () => {
    const url = window.location.href;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    toast.success("Challenge link copied to clipboard.");
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleAcceptChallenge = async () => {
    if (!battleId) return;
    if (!user) {
      toast.info("Sign in to accept this 1v1 challenge.");
      navigate(`/signin?redirect=/battle/${battleId}`);
      return;
    }
    if ((user.coins || 0) < (battle?.stakeAmount || 0)) {
      toast.error(`Not enough coins: you have ${user.coins || 0}, while this match requires ${battle?.stakeAmount || 0}.`);
      return;
    }

    try {
      setJoiningBattle(true);
      const updated = await apiRequest<Battle>(`/api/battles/${battleId}/join`, {
        method: "POST",
      });
      setBattle(updated);

      if (refreshUser) await refreshUser();
      toast.success("Challenge accepted. Match starting now.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't join the match. Please try again.");
    } finally {
      setJoiningBattle(false);
    }
  };

  const sampleCases =
    (problem?.examples && problem.examples.length > 0 ? problem.examples : null) ||
    problem?.testCases?.filter(t => !t.isHidden).map(t => ({ ...t, output: t.expectedOutput })) ||
    [];
  const activeCaseIdx = Math.min(selectedCaseTab, Math.max(0, sampleCases.length - 1));

  const isHost = Boolean(user && battle && (battle.creatorId === user.id || battle.participants?.[0]?.userId === user.id));
  const isParticipant = Boolean(user && battle && battle.participants?.some((p) => p.userId === user.id));
  const hostUser = battle?.creator || (battle?.participants?.[0] ? { username: battle.participants[0].username || battle.participants[0].user?.username, avatarUrl: battle.participants[0].avatarUrl || battle.participants[0].user?.avatarUrl } : null);
  const secondParticipant = battle?.participants?.find((p) => p.userId !== battle?.creatorId);
  const challengerUser = secondParticipant ? { username: secondParticipant.username || secondParticipant.user?.username, avatarUrl: secondParticipant.avatarUrl || secondParticipant.user?.avatarUrl } : null;


  if (loadingBattle && !battle) {
    return <BattleArenaSkeleton />;
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0D0E12] text-[#F4F4F5] overflow-hidden font-sans select-none">
      {/* Top 1v1 Battle Header */}
      <header className="min-h-14 py-2 lg:py-0 bg-[#101116] border-b border-[#2C303A] px-3 sm:px-4 flex flex-wrap items-center justify-between gap-2 shrink-0 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => handleBackToArena("/")}
            aria-label="Evermore home"
            className="flex items-center hover:opacity-85 transition shrink-0"
          >
            <BrandLogo variant="mark" size="md" />
          </button>

          <button
            type="button"
            onClick={() => handleBackToArena("/battles")}
            className="h-8 flex items-center gap-1.5 text-[#A1A1AA] hover:text-[#F4F4F5] text-xs font-medium px-2.5 bg-[#181A20] hover:bg-[#1F222B] border border-[#2C303A] hover:border-[#4776F5]/50 rounded-lg transition shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Arena</span>
          </button>

          <div className="h-4 w-px bg-[#2C303A] hidden sm:block" />

          <span
            className={`text-[10px] px-2.5 py-1 rounded-md font-mono font-semibold uppercase tracking-wider truncate ${
              battle?.status === "RUNNING"
                ? "bg-[#34D399]/10 text-[#34D399] border border-[#34D399]/30"
                : battle?.status === "COMPLETED"
                ? "bg-[#242B50] text-[#4776F5] border border-[#4776F5]/30"
                : battle?.status === "CANCELLED"
                ? "bg-[#F87171]/10 text-[#F87171] border border-[#F87171]/30"
                : "bg-[#FBBF24]/10 text-[#FBBF24] border border-[#FBBF24]/30"
            }`}
          >
            {battle?.status === "RUNNING"
              ? "Live Match"
              : battle?.status === "WAITING"
              ? "Waiting"
              : battle?.status || "Preparing"}
          </span>
        </div>

        {/* Center: Countdown Clock & Prize Pot */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {battle?.status === "RUNNING" ? (
            <div
              className={`h-8 font-mono text-xs font-semibold px-3 rounded-lg border flex items-center gap-1.5 transition ${
                timeLeft !== null && timeLeft < 120
                  ? "bg-[#F87171]/15 border-[#F87171]/60 text-[#F87171]"
                  : "bg-[#181A20] border-[#2C303A] text-[#4776F5]"
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>
                {timeLeft !== null
                  ? `${Math.floor(timeLeft / 60)}:${String(timeLeft % 60).padStart(2, "0")}`
                  : "--:--"}
              </span>
            </div>
          ) : battle?.status === "WAITING" ? (
            <div className="h-8 font-mono text-xs text-[#A1A1AA] bg-[#181A20] border border-[#2C303A] px-3 rounded-lg hidden md:flex items-center gap-2">
              <Loader2 className="w-3 h-3 animate-spin text-[#4776F5]" />
              <span>Matching...</span>
            </div>
          ) : null}

          <div className="h-8 flex items-center gap-1.5 bg-[#181A20] px-3 rounded-lg border border-[#2C303A] text-xs font-medium">
            <Coins className="w-3.5 h-3.5 text-[#FBBF24]" />
            <span className="text-[#FBBF24] font-mono">{(battle?.stakeAmount ?? 0) * 2}</span>
          </div>
        </div>

        {/* Right: Opponent Progress Alert, Theme Toggle & Forfeit Action */}
        <div className="flex items-center gap-2">
          {opponentProgress && battle?.status === "RUNNING" && (
            <div className="hidden xl:block text-[11px] text-[#4776F5] bg-[#242B50] px-2.5 py-1 rounded-md border border-[#4776F5]/30">
              {opponentProgress}
            </div>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="h-8 w-8 flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] bg-[#181A20] hover:bg-[#1F222B] border border-[#2C303A] rounded-lg transition"
          >
            {theme === "dark" ? <Sun className="w-3.5 h-3.5 text-[#FBBF24]" /> : <Moon className="w-3.5 h-3.5 text-[#4776F5]" />}
          </button>

          {battle?.status === "RUNNING" && (
            <button
              type="button"
              onClick={() => {
                setPendingExitRoute("/battles");
                setShowForfeitModal(true);
              }}
              className="h-8 text-xs text-[#F87171] hover:text-[#F4F4F5] px-2.5 bg-[#F87171]/10 hover:bg-[#F87171]/25 border border-[#F87171]/40 rounded-lg font-medium transition flex items-center gap-1.5"
            >
              <Flag className="w-3 h-3" />
              <span>Forfeit</span>
            </button>
          )}

          {battle?.status === "WAITING" && isHost && (
            <button
              type="button"
              onClick={handleCancelWaitingLobby}
              disabled={cancellingLobby}
              className="h-8 text-xs text-[#A1A1AA] hover:text-[#F87171] disabled:opacity-50 px-3 bg-[#181A20] hover:bg-[#F87171]/15 border border-[#2C303A] hover:border-[#F87171]/40 rounded-lg font-medium transition flex items-center gap-1.5"
            >
              {cancellingLobby && <Loader2 className="w-3 h-3 animate-spin" />}
              <span className="hidden sm:inline">{cancellingLobby ? "Cancelling..." : "Cancel Match"}</span>
              <span className="sm:hidden">{cancellingLobby ? "..." : "Cancel"}</span>
            </button>
          )}
        </div>
      </header>
      <TopProgressBar active={runningTests || submitting} color="amber" />

      {/* Forfeit Confirmation Warning Modal */}
      <Modal
        isOpen={showForfeitModal}
        onClose={() => !forfeiting && setShowForfeitModal(false)}
        ariaLabel="Forfeit battle confirmation"
        maxWidthClass="max-w-md"
      >
        <div className="bg-[#181A20] border border-[#F87171]/40 rounded-xl p-5 w-full shadow-2xl space-y-4">
          <div className="flex items-center gap-3 text-[#F87171]">
            <div className="h-9 w-9 rounded-lg bg-[#F87171]/10 border border-[#F87171]/30 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#F4F4F5]">Forfeit Match?</h3>
              <p className="text-[11px] text-[#A1A1AA]">Leaving an active match gives your opponent the win</p>
            </div>
          </div>

          <p className="text-xs text-[#F4F4F5] leading-relaxed bg-[#101116] p-3 rounded-lg border border-[#F87171]/30">
            Exiting now will <strong className="text-[#F87171]">immediately forfeit</strong> this match. {Boolean(battle?.stakeAmount) && "Your stake will go to your opponent."}
          </p>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowForfeitModal(false)}
              disabled={forfeiting}
              className="px-3.5 py-1.5 bg-[#1F222B] hover:bg-[#2C303A] disabled:opacity-50 text-[#F4F4F5] text-xs font-medium rounded-lg border border-[#2C303A] transition"
            >
              Stay & Continue
            </button>
            <button
              type="button"
              onClick={confirmForfeitAndLeave}
              disabled={forfeiting}
              className="px-3.5 py-1.5 bg-[#F87171] hover:bg-[#EF4444] disabled:opacity-60 text-[#0D0E12] text-xs font-semibold rounded-lg transition shadow-sm flex items-center gap-1.5"
            >
              {forfeiting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{forfeiting ? "Forfeiting..." : "Forfeit match"}</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* Victory / Defeat / Opponent Left Modal */}
      <Modal
        isOpen={Boolean(winnerModalData)}
        onClose={() => navigate("/battles")}
        ariaLabel="Battle result"
        maxWidthClass="max-w-md"
      >
        {winnerModalData && (
          <div className="bg-[#181A20] border border-[#2C303A] rounded-xl p-6 w-full shadow-2xl space-y-5 text-center relative overflow-hidden">
            <div
              className={`inline-flex items-center justify-center h-14 w-14 rounded-xl mx-auto ${
                winnerModalData.isWinner
                  ? "bg-[#34D399]/15 border border-[#34D399]/40 text-[#34D399] shadow-md"
                  : "bg-[#F87171]/15 border border-[#F87171]/40 text-[#F87171]"
              }`}
            >
              <Trophy className="w-7 h-7" />
            </div>

            <div className="space-y-1.5">
              <h2 className="text-xl font-bold text-[#F4F4F5] tracking-tight">
                {winnerModalData.isWinner
                  ? winnerModalData.reason === "OPPONENT_LEFT" || winnerModalData.reason === "OPPONENT_FORFEIT"
                    ? "Opponent left! You won!"
                    : "Victory! Battle Won!"
                  : "Match Concluded"}
              </h2>
              <p className="text-xs text-[#A1A1AA] max-w-xs mx-auto leading-relaxed">
                {winnerModalData.isWinner
                  ? "Your opponent left or forfeited the 1v1 battle. The total pot has been credited to your account balance!"
                  : "This 1v1 battle has concluded."}
              </p>
            </div>

            {winnerModalData.isWinner && (
              <div className="p-3 bg-[#101116] border border-[#FBBF24]/30 rounded-lg flex items-center justify-center gap-3">
                <Coins className="w-5 h-5 text-[#FBBF24]" />
                <div className="text-left">
                  <div className="text-[10px] uppercase font-bold text-[#FBBF24] tracking-wider">Prize Pot Awarded</div>
                  <div className="text-lg font-bold text-[#F4F4F5] font-mono">+{winnerModalData.potWon} Coins</div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => navigate("/battles")}
                className="px-4 py-2 bg-[#1F222B] hover:bg-[#2C303A] text-[#F4F4F5] text-xs font-medium rounded-lg border border-[#2C303A] transition"
              >
                Return to Hub
              </button>
              <button
                type="button"
                onClick={() => navigate("/battles")}
                className="px-4 py-2 bg-[#4776F5] hover:bg-[#3B63D9] text-[#F4F4F5] text-xs font-semibold rounded-lg shadow-sm transition"
              >
                Find Next Match
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Winner Banner */}
      {winnerNotice && (
        <div className="bg-[#34D399]/15 border-b border-[#34D399]/40 px-6 py-2.5 text-center text-sm font-black text-[#34D399] flex items-center justify-center gap-2">
          <span>{winnerNotice}</span>
        </div>
      )}

      {/* Time Expired Banner */}
      {timeExpiredNotice && !winnerNotice && (
        <div className="bg-[#F87171]/15 border-b border-[#F87171]/40 px-6 py-2 text-center text-xs font-bold text-[#F87171] flex items-center justify-center gap-2">
          <Clock className="w-3.5 h-3.5 text-[#F87171]" />
          <span>Time limit reached—this match has concluded.</span>
        </div>
      )}

      {/* 
        CRITICAL VIEW 1: WAITING LOBBY (Opponent has NOT joined yet)
        Question, editor, and test cases are strictly LOCKED and HIDDEN!
      */}
      {battle?.status === "WAITING" ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-10 bg-[#0D0E12] relative overflow-y-auto">
          {/* Subtle Blueish Ambient Light */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[420px]"
            style={{
              background:
                "radial-gradient(ellipse 75% 55% at 50% 0%, rgba(71, 118, 245, 0.14), transparent 72%)",
            }}
          />

          <div className="max-w-3xl w-full relative z-10 space-y-6">
            {/* Wide Header Summary */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#2C303A]/80">
              <div className="flex items-start gap-3.5">
                <div className="h-10 w-10 rounded-xl bg-[#242B50] border border-[#4776F5]/40 text-[#4776F5] flex items-center justify-center shrink-0 mt-0.5">
                  <Swords className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-xl font-bold text-[#F4F4F5] tracking-tight">
                    {!isParticipant
                      ? "You've Been Challenged"
                      : isHost
                      ? "Waiting for an Opponent"
                      : "Preparing Your Match..."}
                  </h2>
                  <p className="text-xs text-[#A1A1AA] leading-relaxed max-w-lg">
                    {!isParticipant
                      ? `@${hostUser?.username || "A challenger"} invited you to a timed 1v1 coding duel. Accept below to begin.`
                      : isHost
                      ? "Matchmaking is active. Your 15-minute duel starts automatically the moment an opponent joins."
                      : "Matched! Syncing the challenge and countdown clock for both competitors..."}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 px-3.5 py-2 rounded-xl bg-[#101116] border border-[#2C303A] text-xs font-mono shrink-0 self-start sm:self-auto">
                <span className="text-[#A1A1AA]">
                  Stake <strong className="text-[#F4F4F5]">{battle.stakeAmount}</strong>
                </span>
                <span className="text-[#2C303A]">•</span>
                <span className="inline-flex items-center gap-1 text-[#FBBF24] font-semibold">
                  <Coins className="w-3.5 h-3.5" />
                  <span>Prize {battle.stakeAmount * 2}</span>
                </span>
              </div>
            </div>

            {/* Wide 2-Player Matchup Row */}
            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-4">
              {/* Player 1 (Host) */}
              <div className="p-4 bg-[#101116] border border-[#2C303A] rounded-xl flex items-center gap-3.5">
                <UserAvatar
                  src={hostUser?.avatarUrl}
                  username={hostUser?.username || "Host"}
                  className="h-10 w-10 rounded-lg bg-[#1F222B] text-[#4776F5] text-xs font-bold flex items-center justify-center shrink-0 overflow-hidden"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#4776F5]">
                    Player 1 · Host
                  </div>
                  <div className="font-semibold text-sm text-[#F4F4F5] truncate mt-0.5">
                    {hostUser?.username || "Host Player"}
                  </div>
                  <div className="text-[11px] text-[#34D399] mt-0.5 flex items-center gap-1.5 font-mono">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
                    <span>Ready in Arena</span>
                  </div>
                </div>
              </div>

              {/* Center VS Pill */}
              <div className="flex items-center justify-center">
                <span className="px-3 py-1 rounded-full bg-[#242B50] border border-[#4776F5]/40 text-[11px] font-mono font-bold text-[#4776F5]">
                  VS
                </span>
              </div>

              {/* Player 2 (Challenger) */}
              <div
                className={`p-4 rounded-xl flex items-center gap-3.5 ${
                  isParticipant && !isHost
                    ? "bg-[#101116] border border-[#2C303A]"
                    : !isParticipant && user
                    ? "bg-[#101116] border border-[#4776F5]/50"
                    : "bg-[#101116]/70 border border-dashed border-[#2C303A]"
                }`}
              >
                {(isParticipant && !isHost && user) || (!isParticipant && user) || challengerUser ? (
                  <UserAvatar
                    src={
                      isParticipant && !isHost
                        ? user?.avatarUrl
                        : !isParticipant && user
                        ? user.avatarUrl
                        : challengerUser?.avatarUrl
                    }
                    username={
                      isParticipant && !isHost
                        ? user?.username
                        : !isParticipant && user
                        ? user.username
                        : challengerUser?.username || "?"
                    }
                    className="h-10 w-10 rounded-lg bg-[#1F222B] text-[#4776F5] text-xs font-bold flex items-center justify-center shrink-0 overflow-hidden"
                  />
                ) : (
                  <div className="h-10 w-10 rounded-lg bg-[#181A20] border border-[#2C303A] flex items-center justify-center shrink-0">
                    <Loader2 className="w-4 h-4 animate-spin text-[#4776F5]" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div
                    className={`text-[10px] font-mono font-semibold uppercase tracking-wider ${
                      isParticipant && !isHost
                        ? "text-[#34D399]"
                        : !isParticipant && user
                        ? "text-[#4776F5]"
                        : "text-[#A1A1AA]"
                    }`}
                  >
                    Player 2 · Challenger
                  </div>
                  <div className="font-semibold text-sm text-[#F4F4F5] truncate mt-0.5">
                    {isParticipant && !isHost
                      ? user?.username
                      : !isParticipant && user
                      ? `${user.username} (You)`
                      : challengerUser?.username || "Searching for opponent..."}
                  </div>
                  <div className="text-[11px] text-[#71717A] mt-0.5 flex items-center gap-1.5 font-mono">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isParticipant && !isHost
                          ? "bg-[#34D399]"
                          : !isParticipant && user
                          ? "bg-[#4776F5]"
                          : "bg-[#4776F5] animate-pulse"
                      }`}
                    />
                    <span>
                      {isParticipant && !isHost
                        ? "Ready in Arena"
                        : !isParticipant && user
                        ? "Ready to Accept"
                        : "Waiting for opponent to join"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Challenger Action */}
            {!isParticipant && (
              <div className="p-4 rounded-xl bg-[#101116] border border-[#2C303A] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-[#F4F4F5]">
                    Ready to compete?
                  </div>
                  <p className="text-xs text-[#A1A1AA]">
                    {battle.stakeAmount ? "Stake " + battle.stakeAmount + " coins to start the match." : "Accept to reveal the problem and start the timer."}
                  </p>
                </div>

                {!user ? (
                  <button
                    type="button"
                    onClick={() => navigate(`/signin?redirect=/battle/${battleId}`)}
                    className="h-9 px-5 bg-[#4776F5] hover:bg-[#3B63D9] text-[#F4F4F5] font-semibold rounded-lg transition flex items-center justify-center gap-2 text-xs shrink-0"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Sign In to Accept</span>
                  </button>
                ) : (user.coins || 0) >= battle.stakeAmount ? (
                  <button
                    type="button"
                    onClick={handleAcceptChallenge}
                    disabled={joiningBattle}
                    className="h-9 px-5 bg-[#4776F5] hover:bg-[#3B63D9] text-[#F4F4F5] font-semibold rounded-lg transition flex items-center justify-center gap-2 text-xs shrink-0"
                  >
                    {joiningBattle ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Joining Match...</span>
                      </>
                    ) : (
                      <>
                        <Swords className="w-3.5 h-3.5" />
                        <span>{battle.stakeAmount ? "Accept and stake " + battle.stakeAmount + " coins" : "Accept match"}</span>
                      </>
                    )}
                  </button>
                ) : (
                  <div className="text-xs text-[#F87171] font-medium shrink-0">
                    Insufficient coins ({user.coins || 0} / {battle.stakeAmount} required)
                  </div>
                )}
              </div>
            )}

            {/* Host Direct Invite Bar */}
            {isHost && (
              <div className="p-4 sm:p-5 rounded-xl bg-[#101116] border border-[#2C303A] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span className="text-xs font-semibold text-[#F4F4F5]">
                    Invite an Opponent Directly
                  </span>
                  <span className="text-[11px] text-[#71717A]">
                    Share this link with a friend or teammate to start immediately.
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    readOnly
                    value={window.location.href}
                    className="flex-1 h-9 px-3 bg-[#0D0E12] border border-[#2C303A] rounded-lg text-xs text-[#A1A1AA] font-mono select-all outline-none"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={copyBattleLink}
                      className="h-9 px-4 bg-[#4776F5] hover:bg-[#3B63D9] text-[#F4F4F5] text-xs font-semibold rounded-lg transition flex items-center gap-1.5"
                    >
                      {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedLink ? "Copied" : "Copy Link"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelWaitingLobby}
                      disabled={cancellingLobby}
                      className="h-9 px-3.5 text-xs text-[#A1A1AA] hover:text-[#F87171] disabled:opacity-50 bg-[#181A20] hover:bg-[#F87171]/10 border border-[#2C303A] hover:border-[#F87171]/40 rounded-lg font-medium transition flex items-center gap-1.5"
                    >
                      {cancellingLobby && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{cancellingLobby ? "Closing..." : "Cancel & Refund"}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Subtle Sync Note */}
            <div className="flex items-center justify-center gap-2 text-[11px] text-[#71717A]">
              <Lock className="w-3.5 h-3.5 text-[#4776F5] shrink-0" />
              <span>Both players receive the same problem and countdown simultaneously once matched.</span>
            </div>
          </div>
        </div>
      ) : (
        /* 
          CRITICAL VIEW 2: ACTIVE BATTLE (RUNNING or COMPLETED)
          Problem Description (Left) vs Code Editor (Right)
        */
        <div
          ref={splitContainerRef}
          className="flex-1 flex flex-col lg:flex-row overflow-hidden min-h-0"
        >
          {/* Mobile/Tablet Pane Switcher */}
          <div className="lg:hidden flex items-center gap-1 px-3 py-2 bg-[#101116] border-b border-[#2C303A] shrink-0">
            <button
              type="button"
              onClick={() => setMobilePane("problem")}
              className={`flex-1 py-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                mobilePane === "problem" ? "bg-[#242B50] text-[#F4F4F5]" : "text-[#A1A1AA] hover:text-[#F4F4F5]"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Problem</span>
            </button>
            <button
              type="button"
              onClick={() => setMobilePane("editor")}
              className={`flex-1 py-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                mobilePane === "editor" ? "bg-[#242B50] text-[#F4F4F5]" : "text-[#A1A1AA] hover:text-[#F4F4F5]"
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span>Code Editor</span>
            </button>
          </div>

          {/* Left Panel: Problem Statement */}
          <div
            style={{ "--battle-left-w": `${splitPct}%`  } as React.CSSProperties}
            className={`${
              mobilePane === "problem" ? "flex" : "hidden lg:flex"
            } w-full lg:w-[var(--battle-left-w)] flex-1 lg:flex-none border-b lg:border-b-0 bg-[#181A20] flex-col min-h-0 overflow-y-auto p-5`}
          >
            {problem ? (
              <div className="space-y-4">
                {/* Problem Title & Difficulty Badge */}
                <div className="flex items-center justify-between gap-2">
                  <h1 className="text-xl font-bold text-[#F4F4F5]">
                    {problem.externalId ? `${problem.externalId}. ` : ""}
                    {problem.title}
                  </h1>
                  <span
                    className={`text-xs px-2.5 py-0.5 rounded-full font-bold uppercase shrink-0 ${
                      problem.difficulty === "EASY"
                        ? "bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30"
                        : problem.difficulty === "HARD"
                        ? "bg-[#F87171]/15 text-[#F87171] border border-[#F87171]/30"
                        : "bg-[#FBBF24]/15 text-[#FBBF24] border border-[#FBBF24]/30"
                    }`}
                  >
                    {problem.difficulty}
                  </span>
                </div>

                {/* Topics */}
                {problem.topics && problem.topics.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {problem.topics.map((t) => (
                      <span
                        key={t}
                        className="text-[11px] px-2 py-0.5 bg-[#1F222B] text-[#A1A1AA] rounded-md border border-[#2C303A]"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}

                {/* Description */}
                <div className="text-xs text-[#F4F4F5]/90 leading-relaxed whitespace-pre-line pt-2">
                  {problem.description}
                </div>

                {/* Examples */}
                {sampleCases && sampleCases.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <h3 className="text-xs font-bold text-[#F4F4F5] uppercase tracking-wider">Examples</h3>
                    {sampleCases.map((ex, idx) => (
                      <div
                        key={idx}
                        className="p-3 bg-[#101116] rounded-xl border border-[#2C303A] font-mono text-xs space-y-1.5"
                      >
                        <div className="text-[#A1A1AA] font-semibold font-sans text-[11px]">Example {idx + 1}:</div>
                        <div>
                          <span className="text-[#71717A]">Input: </span>
                          <span className="text-[#F4F4F5]">{ex.input}</span>
                        </div>
                        <div>
                          <span className="text-[#71717A]">Output: </span>
                          <span className="text-[#34D399]">{ex.output}</span>
                        </div>
                        {ex.explanation && (
                          <div className="text-[#A1A1AA] text-[11px] font-sans italic pt-1">
                            Explanation: {ex.explanation}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Constraints */}
                {problem.constraints && problem.constraints.length > 0 && (
                  <div className="space-y-1.5 pt-2">
                    <h3 className="text-xs font-bold text-[#F4F4F5] uppercase tracking-wider">Constraints</h3>
                    <ul className="list-disc list-inside space-y-1 text-xs text-[#A1A1AA] font-mono">
                      {problem.constraints.map((c, idx) => (
                        <li key={idx}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4 py-4">
                <Skeleton className="h-6 w-56" />
                <div className="flex gap-2">
                  <Skeleton className="h-5 w-16" />
                  <Skeleton className="h-5 w-20" />
                </div>
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-11/12" />
                <Skeleton className="h-24 w-full rounded-xl" />
              </div>
            )}
          </div>

          {/* Desktop Left/Right Split Drag Resizer (30% - 70%) */}
          <div
            title="Drag to resize panes (double-click to reset)"
            role="separator"
            tabIndex={0}
            aria-label="Resize battle editor"
            aria-orientation="vertical"
            aria-valuemin={30}
            aria-valuemax={70}
            aria-valuenow={splitPct}
            onKeyDown={event => {
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
              event.preventDefault();
              const width = Math.max(30, Math.min(70, splitPct + (event.key === "ArrowRight" ? 2 : -2)));
              setSplitPct(width);
              localStorage.setItem("evermore_battle_split_pct", String(width));
            }}
            onPointerDown={(e) => {
              e.preventDefault();
              resizingSplitRef.current = true;
              setIsResizingSplit(true);
              document.body.style.cursor = "col-resize";
              document.body.style.userSelect = "none";
            }}
            onDoubleClick={() => {
              setSplitPct(50);
              localStorage.setItem("evermore_battle_split_pct", "50");
            }}
            className="hidden lg:flex w-1.5 cursor-col-resize items-center justify-center bg-transparent hover:bg-[#4776F5]/40 transition-colors shrink-0 z-20"
          >
            <div className={`w-0.5 h-full ${isResizingSplit ? "bg-[#4776F5]" : "bg-[#2C303A]"}`} />
          </div>

          {/* Right Panel: Code Editor & Testcases Runner */}
          <div
            className={`${
              mobilePane === "editor" ? "flex" : "hidden lg:flex"
            } w-full lg:flex-1 flex-1 flex-col min-h-0 min-w-0 bg-[#111318]`}
          >
            {/* Editor Header: Custom Language selector & Modern Actions */}
            <div className="h-12 bg-[#101116] border-b border-[#2C303A] px-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <CustomLanguageSelect
                  value={language}
                  onChange={setLanguage}
                  options={SUPPORTED_LANGUAGES.map((l) => ({
                    id: l.id,
                    label: l.label,
                    monacoLang: l.monaco,
                  }))}
                />

                <button
                  onClick={() => setShowPrefsModal(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#181A20] hover:bg-[#1F222B] border border-[#2C303A] hover:border-[#4776F5]/50 rounded-xl text-xs font-semibold text-[#F4F4F5] transition"
                  title="Editor Theme Preferences"
                >
                  <Sliders className="w-3.5 h-3.5 text-[#4776F5]" />
                  <span className="hidden sm:inline">Theme</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                {/* Run Tests Button */}
                <button
                  onClick={handleRunTests}
                  disabled={runningTests || submitting || battle?.status === "COMPLETED"}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold shadow transition ${
                    runningTests || battle?.status === "COMPLETED"
                      ? "bg-[#1F222B] text-[#71717A] cursor-not-allowed"
                      : "bg-[#181A20] hover:bg-[#1F222B] text-[#F4F4F5] border border-[#2C303A] hover:border-[#4776F5]/50"
                  }`}
                >
                  {runningTests ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4776F5]" />
                      <span>Running...</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current text-[#34D399]" />
                      <span>Run Tests</span>
                    </>
                  )}
                </button>

                {/* Submit Button */}
                <button
                  onClick={handleSubmitCode}
                  disabled={submitting || runningTests || battle?.status === "COMPLETED"}
                  className={`flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold shadow-md transition ${
                    submitting || battle?.status === "COMPLETED"
                      ? "bg-[#1F222B] text-[#71717A] cursor-not-allowed"
                      : "bg-[#4776F5] hover:bg-[#3B63D9] text-[#F4F4F5]"
                  }`}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Submitting...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Submit</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Code Editor */}
            <div className="flex-1 min-h-0 relative">
              <Editor
                height="100%"
                language={SUPPORTED_LANGUAGES.find((l) => l.id === language)?.monaco || "python"}
                value={code}
                theme={resolveEditorTheme(editorPrefs.theme, theme)}
                loading={
                  <div className="h-full w-full flex flex-col items-center justify-center bg-[#111318] text-[#A1A1AA] text-xs gap-2">
                    <Loader2 className="w-5 h-5 animate-spin text-[#4776F5]" />
                    <span className="font-mono">Initializing code editor...</span>
                  </div>
                }
                beforeMount={(monaco: Monaco) => {
                  registerAllEditorThemes(monaco);
                }}
                onChange={(val) => setCode(val || "")}
                options={{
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

            {/* Bottom Test Cases & Execution Verdict Drawer */}
            <div className="h-60 border-t border-[#2C303A] bg-[#181A20] flex flex-col shrink-0">
              {/* Drawer Tabs */}
              <div className="h-9 px-4 bg-[#101116] border-b border-[#2C303A] flex items-center justify-between text-xs shrink-0">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setBottomTab("testcase")}
                    className={`px-2.5 py-1 rounded font-semibold ${
                      bottomTab === "testcase" ? "bg-[#242B50] text-[#F4F4F5]" : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                    }`}
                  >
                    Test Cases ({sampleCases.length})
                  </button>
                  <button
                    onClick={() => setBottomTab("result")}
                    className={`px-2.5 py-1 rounded font-semibold ${
                      bottomTab === "result" ? "bg-[#242B50] text-[#F4F4F5]" : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                    }`}
                  >
                    Test Result
                  </button>
                </div>

                {testResult && (
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <span
                      className={
                        testResult.passedCount === testResult.totalRunCount
                          ? "text-[#34D399] font-bold"
                          : "text-[#F87171] font-bold"
                      }
                    >
                      {testResult.passedCount} / {testResult.totalRunCount} Passed
                    </span>
                    <span className="text-[#71717A]">({testResult.runtime}ms)</span>
                  </div>
                )}
              </div>

              {/* Drawer Content */}
              <div className="flex-1 p-3 overflow-auto font-mono text-xs">
                {bottomTab === "testcase" ? (
                  <div className="space-y-3">
                    <label className="grid gap-1 text-xs">
                      Custom input
                      <textarea className="rounded border border-[#2C303A] bg-[#111318] p-2 font-mono" rows={2}
                        placeholder="Leave empty to run the examples" value={customInput} maxLength={100000}
                        onChange={event => setCustomInput(event.target.value)} />
                    </label>
                    <div className="flex gap-2">
                      {sampleCases.map((_, idx) => (
                        <button
                          key={idx}
                          onClick={() => setSelectedCaseTab(idx)}
                          className={`px-3 py-1 rounded text-xs font-semibold ${
                            activeCaseIdx === idx
                              ? "bg-[#242B50] text-[#F4F4F5] border border-[#4776F5]/50"
                              : "bg-[#101116] text-[#A1A1AA] hover:text-[#F4F4F5]"
                          }`}
                        >
                          Case {idx + 1}
                        </button>
                      ))}
                    </div>

                    {sampleCases.length > 0 && sampleCases[activeCaseIdx] && (
                      <div className="p-3 bg-[#101116] rounded border border-[#2C303A] space-y-2">
                        <div>
                          <span className="text-[#71717A] block mb-1">Input:</span>
                          <pre className="bg-[#111318] p-2 rounded text-[#F4F4F5] whitespace-pre-wrap">
                            {sampleCases[activeCaseIdx].input}
                          </pre>
                        </div>
                        <div>
                          <span className="text-[#71717A] block mb-1">Expected Output:</span>
                          <pre className="bg-[#111318] p-2 rounded text-[#34D399] whitespace-pre-wrap">
                            {sampleCases[activeCaseIdx]?.output}
                          </pre>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div>
                    {runningTests || submitting ? (
                      <div className="py-10 flex flex-col items-center justify-center gap-2.5 text-xs text-[#F4F4F5] font-sans">
                        <Loader2 className="w-5 h-5 animate-spin text-[#4776F5]" />
                        <span className="font-medium">
                          {submitting
                            ? "Checking your solution against public and hidden test cases..."
                            : "Running your code against sample test cases..."}
                        </span>
                      </div>
                    ) : submitResult ? (
                      <div className="space-y-3 font-sans">
                        <div className="flex items-center gap-3">
                          <span
                            className={`text-xs font-bold px-2.5 py-1 rounded font-mono ${
                              submitResult.status === "ACCEPTED"
                                ? "bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/40"
                                : submitResult.status === "TIME_LIMIT"
                                ? "bg-[#FBBF24]/15 text-[#FBBF24] border border-[#FBBF24]/40"
                                : submitResult.status === "MEMORY_LIMIT"
                                ? "bg-[#FBBF24]/15 text-[#FBBF24] border border-[#FBBF24]/40"
                                : "bg-[#F87171]/15 text-[#F87171] border border-[#F87171]/40"
                            }`}
                          >
                            {submitResult.status}
                          </span>
                          <span className="text-[#A1A1AA] text-xs font-mono">
                            Runtime: {submitResult.runtime}ms • Passed {submitResult.passedCount} / {submitResult.totalCount} tests
                          </span>
                        </div>

                        {submitResult.compileError && (
                          <div className="space-y-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#F87171]">Compilation Error</span>
                            <pre className="p-3 bg-[#F87171]/10 border border-[#F87171]/30 rounded-lg text-[#F87171] text-xs font-mono whitespace-pre-wrap overflow-x-auto">
                              {submitResult.compileError}
                            </pre>
                          </div>
                        )}

                        {submitResult.error && !submitResult.compileError && (
                          <div className="space-y-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#F87171]">Execution Error</span>
                            <pre className="p-3 bg-[#F87171]/10 border border-[#F87171]/30 rounded-lg text-[#F87171] text-xs font-mono whitespace-pre-wrap overflow-x-auto">
                              {submitResult.error}
                            </pre>
                          </div>
                        )}
                      </div>
                    ) : testResult ? (
                      <div className="space-y-3 font-sans">
                        <div className="flex items-center gap-3">
                          <span
                            className={`text-xs font-bold px-2.5 py-1 rounded font-mono ${
                              testResult.status === "ACCEPTED"
                                ? "bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/40"
                                : testResult.status === "TIME_LIMIT"
                                ? "bg-[#FBBF24]/15 text-[#FBBF24] border border-[#FBBF24]/40"
                                : testResult.status === "MEMORY_LIMIT"
                                ? "bg-[#FBBF24]/15 text-[#FBBF24] border border-[#FBBF24]/40"
                                : "bg-[#F87171]/15 text-[#F87171] border border-[#F87171]/40"
                            }`}
                          >
                            {testResult.status}
                          </span>
                          <span className="text-[#A1A1AA] text-xs font-mono">
                            {testResult.passedCount} / {testResult.totalRunCount} Test Cases Passed ({testResult.runtime}ms)
                          </span>
                        </div>

                        {testResult.compileError && (
                          <div className="space-y-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#F87171]">Compilation Error</span>
                            <pre className="p-3 bg-[#F87171]/10 border border-[#F87171]/30 rounded-lg text-[#F87171] text-xs font-mono whitespace-pre-wrap overflow-x-auto">
                              {testResult.compileError}
                            </pre>
                          </div>
                        )}

                        {testResult.runtimeError && !testResult.compileError && (
                          <div className="space-y-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#F87171]">Runtime Error</span>
                            <pre className="p-3 bg-[#F87171]/10 border border-[#F87171]/30 rounded-lg text-[#F87171] text-xs font-mono whitespace-pre-wrap overflow-x-auto">
                              {testResult.runtimeError}
                            </pre>
                          </div>
                        )}

                        {testResult.testCases && testResult.testCases.length > 0 && (
                          <div className="space-y-2 pt-2">
                            {testResult.testCases.map((tc, i) => (
                              <div
                                key={i}
                                className={`p-2.5 rounded-lg border ${
                                  tc.status === "ACCEPTED"
                                    ? "bg-[#34D399]/10 border-[#34D399]/30"
                                    : "bg-[#F87171]/10 border-[#F87171]/30"
                                }`}
                              >
                                <div className="flex justify-between items-center mb-1.5">
                                  <span className="font-semibold text-xs text-[#F4F4F5]">Case {i + 1}</span>
                                  <span className={`text-[10px] font-mono font-bold ${tc.status === "ACCEPTED" ? "text-[#34D399]" : "text-[#F87171]"}`}>
                                    {tc.status}
                                  </span>
                                </div>
                                <div className="text-[11px] space-y-1 font-mono text-[#F4F4F5]/90">
                                  <div><span className="text-[#71717A]">Input:</span> {tc.input}</div>
                                  <div><span className="text-[#71717A]">Expected:</span> {tc.expectedOutput}</div>
                                  <div><span className="text-[#71717A]">Actual:</span> {tc.actualOutput || "(none)"}</div>
                                  {tc.error && (
                                    <div className="text-[#F87171] text-[10px] whitespace-pre-wrap pt-1"><span className="font-bold">Diagnostic:</span> {tc.error}</div>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-center text-[#71717A] py-8 text-xs">
                        Click "Run Tests" to test public sample cases or "Submit" to evaluate all test cases.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Editor Theme & Preferences Modal */}
      <EditorPreferencesModal
        isOpen={showPrefsModal}
        onClose={() => setShowPrefsModal(false)}
        preferences={editorPrefs}
        onPreferencesChange={setEditorPrefs}
      />
    </div>
  );
};

export default BattlePage;
