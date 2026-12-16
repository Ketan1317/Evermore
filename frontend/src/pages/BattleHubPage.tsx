import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { AppLayout } from "../components/AppLayout";
import { ListSkeleton } from "../components/Skeleton";
import { useAuth } from "../context/auth-context";
import { useSocket } from "../context/socket-context";
import { apiRequest } from "../api/client";
import type { Battle } from "../types/index.js";
import {
  Swords,
  Coins,
  Zap,
  ArrowRight,
  History,
  AlertCircle,
  Loader2,
  RefreshCw,
  Trophy,
  XCircle,
  Clock,
  Scale,
} from "lucide-react";
import { toast } from "sonner";

export const BattleHubPage: React.FC = () => {
  const { user } = useAuth();
  const { socket } = useSocket();
  const navigate = useNavigate();

  const [battles, setBattles] = useState<Battle[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [stakeAmount, setStakeAmount] = useState<number>(0);
  const [inviteUsername, setInviteUsername] = useState("");
  const [isMatchmaking, setIsMatchmaking] = useState<boolean>(false);
  const [historyFilter, setHistoryFilter] = useState<"ALL" | "WON" | "LOST">("ALL");

  const [refreshIndex, setRefreshIndex] = useState(0);
  const [loadError, setLoadError] = useState("");
  const loadData = () => {
    setLoading(true);
    setRefreshIndex(value => value + 1);
  };

  useEffect(() => {
    let active = true;
    void apiRequest<Battle[]>("/api/battles/user/me").then(
      result => { if (active) { setBattles(result); setLoadError(""); } },
      () => { if (active) setLoadError("Could not load history. Try refreshing."); },
    ).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refreshIndex]);

  useEffect(() => {
    const refresh = () => setRefreshIndex(value => value + 1);
    socket?.on("battle:invited", refresh);
    socket?.on("connect", refresh);
    return () => { socket?.off("battle:invited", refresh); socket?.off("connect", refresh); };
  }, [socket]);

  const handleStartMatchmaking = async () => {
    const userCoins = user?.coins ?? 0;
    if (userCoins < stakeAmount) {
      toast.error(`Not enough coins: you have ${userCoins}, while this match requires ${stakeAmount}.`);
      return;
    }

    setIsMatchmaking(true);
    toast.info(inviteUsername.trim() ? "Sending battle invitation…" : "Finding an opponent at your stake…");
    try {
      const battle = await apiRequest<Battle>(inviteUsername.trim() ? "/api/battles" : "/api/battles/matchmake", {
        method: "POST",
        body: JSON.stringify({ stakeAmount, inviteUsername: inviteUsername.trim() || undefined }),
      });
      navigate(`/battle/${battle.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to start matchmaking. Please try again.");
      setIsMatchmaking(false);
    }
  };

  const winRate =
    user && user.totalBattles > 0
      ? Math.round((user.battlesWon / user.totalBattles) * 100)
      : 0;

  const invitations = battles.filter(battle => battle.status === "WAITING" && battle.creatorId !== user?.id);
  const filteredBattles = battles.filter((b) => {
    if (invitations.includes(b)) return false;
    if (historyFilter === "ALL") return true;
    if (historyFilter === "WON") return b.status === "COMPLETED" && b.winnerId === user?.id;
    if (historyFilter === "LOST") return b.status === "COMPLETED" && b.winnerId && b.winnerId !== user?.id;
    return true;
  });

  return (
    <AppLayout>
      {loadError && <p role="alert" className="px-5 py-3 text-[#F87171]">{loadError}</p>}
      <div className="px-6 py-8 md:px-10 md:py-10 max-w-5xl w-full mx-auto space-y-8 font-sans">
        {invitations.length > 0 && <section className="space-y-3">
          <h2 className="font-semibold">Match invitations</h2>
          {invitations.map(battle => <button key={battle.id} type="button"
            className="block rounded-lg border border-[#2C303A] px-4 py-2 text-left"
            onClick={() => navigate("/battle/" + battle.id)}>
            {battle.creator?.username ?? "Player"} invited you to {battle.stakeAmount ? "a " + battle.stakeAmount + "-coin match" : "a free match"}
          </button>)}
        </section>}
        {/* Sleek Typographic Hero Section */}
        <section className="pb-7 border-b border-[#2C303A]/80 space-y-6">
          <div className="space-y-2.5 max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">
              1v1 Arena
            </h1>

            <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">
              Choose a free or staked match and solve the same problem as your opponent. The first accepted submission wins.
            </p>
          </div>

        </section>

        {/* Sleek Unified Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 bg-[#101116] border border-[#2C303A]/80 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#2C303A]/70">
          <div className="px-5 py-4">
            <span className="text-[11px] font-medium text-[#71717A]">Skill Rating</span>
            <div className="text-xl font-semibold font-mono text-[#F4F4F5] mt-1">
              {user?.rating || 1200}
            </div>
          </div>

          <div className="px-5 py-4">
            <span className="text-[11px] font-medium text-[#71717A]">Available Coins</span>
            <div className="text-xl font-semibold font-mono text-[#FBBF24] mt-1 flex items-center gap-1.5">
              <Coins className="w-4 h-4 text-[#FBBF24]" />
              <span>{user?.coins || 0}</span>
            </div>
          </div>

          <div className="px-5 py-4">
            <span className="text-[11px] font-medium text-[#71717A]">Matches Won</span>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-xl font-semibold font-mono text-[#34D399]">
                {user?.battlesWon || 0}
              </span>
              <span className="text-xs text-[#71717A] font-mono">
                / {user?.totalBattles || 0}
              </span>
            </div>
          </div>

          <div className="px-5 py-4">
            <span className="text-[11px] font-medium text-[#71717A]">Win Rate</span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-semibold font-mono text-[#4776F5]">
                {winRate}%
              </span>
              <span className="text-xs text-[#71717A] font-mono">
                {user?.totalSolved || 0} solved
              </span>
            </div>
          </div>
        </div>

        {/* Sleek Staking & Matchmaking Section */}
        <div className="pb-7 border-b border-[#2C303A]/80 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#F4F4F5]">
                Enter a 1v1 Match
              </h2>
              <p className="text-xs text-[#A1A1AA] mt-0.5">
                Play for rating or choose a coin stake.
              </p>
            </div>
            <div className="px-3 py-1 rounded-lg bg-[#101116] border border-[#2C303A] text-xs text-[#A1A1AA] font-mono self-start sm:self-auto shrink-0">
              {stakeAmount ? <span>Prize pool · {stakeAmount * 2} coins</span> : "No coin stake"}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {[0, 50, 100, 200].map((amount) => (
                <button
                  key={amount}
                  type="button"
                  onClick={() => setStakeAmount(amount)}
                  className={`h-9 px-3.5 rounded-lg text-xs font-mono font-medium transition flex items-center gap-1.5 ${
                    stakeAmount === amount
                      ? "bg-[#242B50] text-[#F4F4F5] border border-[#4776F5]"
                      : "bg-[#101116] text-[#A1A1AA] border border-[#2C303A] hover:text-[#F4F4F5] hover:bg-[#1F222B]"
                  }`}
                >
                  <Coins className="w-3.5 h-3.5 text-[#FBBF24]" />
                  <span>{amount || "Free"}</span>
                  {amount > 0 && <span className="text-[10px] text-[#A1A1AA] font-sans">coins</span>}
                </button>
              ))}
            </div>

            <label className="text-xs">
              Invite a friend <input className="ml-1 rounded border border-[#2C303A] px-2 py-1" placeholder="Username"
                value={inviteUsername} onChange={event => setInviteUsername(event.target.value)} maxLength={24} />
            </label>
            <button
              onClick={handleStartMatchmaking}
              disabled={isMatchmaking || (user ? user.coins < stakeAmount : false)}
              className={`sm:ml-auto h-9 px-5 font-medium text-xs rounded-lg transition flex items-center justify-center gap-2 ${
                isMatchmaking
                  ? "bg-[#1F222B] text-[#A1A1AA] border border-[#2C303A] cursor-not-allowed"
                  : user && user.coins < stakeAmount
                  ? "bg-[#101116] text-[#71717A] border border-[#2C303A] cursor-not-allowed opacity-60"
                  : "bg-[#4776F5] hover:bg-[#3B63D9] text-[#F4F4F5] font-semibold active:scale-[0.99]"
              }`}
            >
              <span>
                {isMatchmaking
                  ? "Finding Opponent..."
                  : user && user.coins < stakeAmount
                  ? `Need ${stakeAmount} Coins (${user.coins} available)`
                  : "Find Your Next Opponent"}
              </span>
              {isMatchmaking ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4776F5]" />
              ) : (
                <Swords className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {user && user.coins < stakeAmount && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-[#F87171]/10 border border-[#F87171]/30 text-xs text-[#F87171]">
              <AlertCircle className="w-4 h-4 text-[#F87171] shrink-0" />
              <span>
                Not enough coins: you have <strong className="font-mono text-[#F4F4F5]">{user.coins} coins</strong>, while this match requires <strong className="font-mono text-[#FBBF24]">{stakeAmount} coins</strong>.
              </span>
            </div>
          )}
        </div>

        {/* Sleek Battle History List */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#F4F4F5] flex items-center gap-2">
                <History className="w-4 h-4 text-[#4776F5]" />
                <span>Battle History ({battles.length})</span>
              </h3>
              <p className="text-xs text-[#A1A1AA] mt-0.5">
                Review past duels, final verdicts, prize pools, and opponent matchups.
              </p>
            </div>

            {/* Filter Tabs & Refresh */}
            <div className="flex flex-wrap items-center gap-1 text-xs">
              {(["ALL", "WON", "LOST"] as const).map((filter) => (
                <button
                  key={filter}
                  onClick={() => setHistoryFilter(filter)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition flex items-center gap-1.5 ${
                    historyFilter === filter
                      ? "bg-[#242B50] text-[#F4F4F5] font-semibold border border-[#4776F5]/40"
                      : "text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#101116]"
                  }`}
                >
                  {filter === "ALL" ? (
                    <span>All</span>
                  ) : filter === "WON" ? (
                    <>
                      <span>Won</span>
                      <Trophy className="w-3 h-3 text-[#34D399]" />
                    </>
                  ) : (
                    <>
                      <span>Lost</span>
                      <XCircle className="w-3 h-3 text-[#F87171]" />
                    </>
                  )}
                </button>
              ))}
              <button
                onClick={loadData}
                disabled={loading}
                aria-label="Refresh battle history"
                title="Refresh battles"
                className="ml-1 p-1.5 text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-50 rounded-lg hover:bg-[#101116] transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[#4776F5]" : ""}`} />
              </button>
            </div>
          </div>

          {loading ? (
            <ListSkeleton rows={4} />
          ) : filteredBattles.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#A1A1AA] space-y-2 flex flex-col items-center border-t border-[#2C303A]/60">
              <div className="h-10 w-10 rounded-xl bg-[#101116] border border-[#2C303A] flex items-center justify-center text-[#4776F5]">
                <Swords className="w-5 h-5" />
              </div>
              <p className="font-semibold text-[#F4F4F5]">No matches found for this filter</p>
              <p className="text-[11px] text-[#71717A]">
                {historyFilter !== "ALL"
                  ? "Switch back to All matches or enter a new 1v1 duel above."
                  : "Your matches and results will appear here."}
              </p>
              {historyFilter !== "ALL" && (
                <button
                  type="button"
                  onClick={() => setHistoryFilter("ALL")}
                  className="mt-1 px-3 py-1.5 rounded-lg bg-[#101116] hover:bg-[#1F222B] border border-[#2C303A] text-xs font-medium text-[#F4F4F5] transition"
                >
                  Show All Matches
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[#2C303A]/45 border-t border-[#2C303A]/60">
              {filteredBattles.map((b) => {
                const isWinner = b.status === "COMPLETED" && b.winnerId === user?.id;
                const isLoser = b.status === "COMPLETED" && b.winnerId && b.winnerId !== user?.id;
                const isWaiting = b.status === "WAITING";
                const isRunning = b.status === "RUNNING";

                const opponentParticipant = b.participants?.find(p => (typeof p.userId === "string" ? p.userId : p.userId.id ?? p.userId._id) !== user?.id);
                const opponentName = opponentParticipant?.user?.username || opponentParticipant?.username || "Challenger";

                return (
                  <div
                    key={b.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate(`/battle/${b.id}`)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        navigate(`/battle/${b.id}`);
                      }
                    }}
                    className="py-3 px-2.5 hover:bg-[#101116] transition flex items-center justify-between cursor-pointer group"
                  >
                    <div className="flex items-center gap-3 min-w-0 pr-3">
                      <div
                        className={`h-7 w-7 rounded flex items-center justify-center text-xs font-bold shrink-0 ${
                          isWinner
                            ? "bg-[#34D399]/15 text-[#34D399]"
                            : isLoser
                            ? "bg-[#F87171]/15 text-[#F87171]"
                            : isWaiting
                            ? "bg-[#FBBF24]/15 text-[#FBBF24] animate-pulse"
                            : isRunning
                            ? "bg-[#4776F5]/15 text-[#4776F5] animate-pulse"
                            : "bg-[#1F222B] text-[#A1A1AA]"
                        }`}
                      >
                        {isWinner ? (
                          <Trophy className="w-3.5 h-3.5" />
                        ) : isLoser ? (
                          <XCircle className="w-3.5 h-3.5" />
                        ) : isWaiting ? (
                          <Clock className="w-3.5 h-3.5" />
                        ) : isRunning ? (
                          <Zap className="w-3.5 h-3.5" />
                        ) : (
                          <Scale className="w-3.5 h-3.5" />
                        )}
                      </div>

                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-xs text-[#F4F4F5] group-hover:text-[#4776F5] transition truncate">
                            {isWaiting
                              ? "Waiting for Challenger (Challenge Hidden)"
                              : b.problem?.title || "Algorithmic Challenge"}
                          </span>
                          {(b.problem?.difficulty) && !isWaiting && (
                            <span className="text-[9px] font-mono font-medium px-1.5 py-0.2 rounded uppercase bg-[#1F222B] text-[#A1A1AA]">
                              {b.problem?.difficulty}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-[11px] text-[#A1A1AA] font-mono">
                          <span>vs <strong className="text-[#F4F4F5] font-sans">{opponentName}</strong></span>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1">
                            Prize: <Coins className="w-3 h-3 text-[#FBBF24]" /> <strong className="text-[#FBBF24]">{b.stakeAmount * 2}</strong>
                          </span>
                          <span>•</span>
                          <span className="text-[#71717A]">{new Date(b.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded ${
                          isWinner
                            ? "bg-[#34D399]/15 text-[#34D399]"
                            : isLoser
                            ? "bg-[#F87171]/15 text-[#F87171]"
                            : isWaiting
                            ? "bg-[#FBBF24]/15 text-[#FBBF24]"
                            : "bg-[#4776F5]/15 text-[#4776F5]"
                        }`}
                      >
                        {isWinner ? "Won" : isLoser ? "Defeat" : isWaiting ? "Waiting" : "Running"}
                      </span>

                      <ArrowRight className="w-3.5 h-3.5 text-[#71717A] group-hover:text-[#F4F4F5] group-hover:translate-x-0.5 transition" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
};

export default BattleHubPage;

