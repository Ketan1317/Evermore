import React, { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { apiRequest } from "../api/client";
import { useResource } from "../utils/useResource";
import { oauthMessage } from "../utils/oauth";
import { LoadingLabel, RequestFeedback } from "../components/RequestFeedback";
import { AppLayout } from "../components/AppLayout";
import { UserAvatar } from "../components/UserAvatar";
import { ProfileSkeleton } from "../components/Skeleton";
import { Modal } from "../components/Modal";
import { useAuth } from "../context/auth-context";
import { LogOut, Loader2, Coins } from "lucide-react";

export const ProfilePage: React.FC = () => {
  const { user, loading, logout, providers, refreshUser } = useAuth();
  const [params] = useSearchParams();
  const connections = useResource<string[]>(user ? "/api/auth/connections" : null);
  const [name, setName] = useState(user?.name ?? user?.username ?? "");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function accountAction(action: string, work: () => Promise<void>) {
    setBusy(action);
    setMessage("");
    setError("");
    try { await work(); }
    catch (error) { setError(error instanceof Error ? error.message : "Could not update your account."); }
    finally { setBusy(""); }
  }
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const handleLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not sign out. Try again.");
      setShowLogoutConfirm(false);
    } finally {
      setSigningOut(false);
    }
  };

  const winRate =
    user && user.totalBattles > 0
      ? Math.round((user.battlesWon / user.totalBattles) * 100)
      : 0;

  return (
    <AppLayout>
      {loading && !user ? (
        <ProfileSkeleton />
      ) : (
      <div className="p-6 md:p-8 max-w-4xl w-full mx-auto space-y-8 font-sans">
        {/* Profile Header */}
        <div className="pb-5 border-b border-[#2C303A] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <UserAvatar
              src={user?.avatarUrl}
              username={user?.username}
              className="h-12 w-12 rounded-lg bg-[#1F222B] border border-[#2C303A] text-[#4776F5] font-bold text-lg flex items-center justify-center overflow-hidden shrink-0"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-semibold text-[#F4F4F5] tracking-tight">{user?.name || user?.username}</h1>
                <span className="text-[11px] px-2 py-0.5 rounded-md bg-[#1F222B] text-[#A1A1AA] border border-[#2C303A] font-mono">
                  @{user?.username}
                </span>
              </div>
              <p className="text-xs text-[#71717A] font-mono mt-0.5">{user?.email}</p>
            </div>
          </div>

          <button
            onClick={() => setShowLogoutConfirm(true)}
            disabled={signingOut}
            className="h-8 flex items-center gap-2 px-3 rounded-lg text-xs font-medium text-[#F87171] bg-[#F87171]/10 hover:bg-[#F87171]/20 disabled:opacity-50 border border-[#F87171]/30 transition self-start sm:self-auto"
          >
            {signingOut ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LogOut className="w-3.5 h-3.5" />
            )}
            <span>{signingOut ? "Signing Out..." : "Sign Out"}</span>
          </button>
        </div>

        {/* Sleek Unified Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 bg-[#101116] border border-[#2C303A]/80 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#2C303A]/70">
          <div className="px-5 py-4">
            <span className="text-[11px] font-medium text-[#71717A]">Skill Rating (ELO)</span>
            <div className="text-xl font-semibold font-mono text-[#F4F4F5] mt-1">
              {user?.rating || 1200}
            </div>
          </div>

          <div className="px-5 py-4">
            <span className="text-[11px] font-medium text-[#71717A]">Arena Coins</span>
            <div className="text-xl font-semibold font-mono text-[#FBBF24] mt-1 flex items-center gap-1.5">
              <Coins className="w-4 h-4 text-[#FBBF24]" />
              <span>{user?.coins || 0}</span>
            </div>
          </div>

          <div className="px-5 py-4">
            <span className="text-[11px] font-medium text-[#71717A]">Victories</span>
            <div className="text-xl font-semibold font-mono text-[#34D399] mt-1">
              {user?.battlesWon || 0}
            </div>
          </div>

          <div className="px-5 py-4">
            <span className="text-[11px] font-medium text-[#71717A]">Win Rate</span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-semibold font-mono text-[#4776F5]">
                {winRate}%
              </span>
              <span className="text-xs text-[#71717A] font-mono">
                {user?.totalBattles || 0} duels
              </span>
            </div>
          </div>
        </div>

        <section className="space-y-4">
          <h2 className="font-semibold">Account settings</h2>
          {(error || oauthMessage(params.get("error"))) && <p role="alert" className="text-[#F87171]">{error || oauthMessage(params.get("error"))}</p>}
          {(message || params.get("connected")) && <p role="status">{message || "Sign-in provider connected."}</p>}
          <form className="flex max-w-sm flex-wrap items-end gap-2" onSubmit={event => {
            event.preventDefault();
            void accountAction("save", async () => {
              await apiRequest("/api/user/me", { method: "PATCH", body: JSON.stringify({ name }) });
              await refreshUser();
              setMessage("Profile saved.");
            });
          }}>
            <label className="grid flex-1 gap-2 text-sm">Display name
              <input className="rounded border border-[#2C303A] p-2" value={name} onChange={event => setName(event.target.value)} required maxLength={80} />
            </label>
            <button disabled={Boolean(busy)} className="rounded bg-[#345AC7] px-3 py-2 text-sm text-white">
              {busy === "save" ? <LoadingLabel>Saving…</LoadingLabel> : "Save"}
            </button>
          </form>
          <h3 className="font-semibold">Connected sign-in providers</h3>
          <RequestFeedback {...connections} label="Loading sign-in providers…" />
          {connections.data && ["google", "github"].map(provider => {
            const label = provider === "google" ? "Google" : "GitHub";
            if (connections.data?.includes(provider)) return <p key={provider} className="text-sm">{label} connected</p>;
            if (!providers.some(available => available === provider)) return null;
            return <button type="button" key={provider} disabled={Boolean(busy)} className="mr-2 rounded border border-[#2C303A] px-3 py-2 text-sm"
              onClick={() => void accountAction(provider, async () => {
                const { url } = await apiRequest<{ url: string }>("/api/auth/" + provider + "/link", { method: "POST", body: "{}" });
                window.location.assign(url);
              })}>{busy === provider ? <LoadingLabel>Connecting…</LoadingLabel> : "Connect " + label}</button>;
          })}
          {connections.data?.length === 0 && !providers.length && <p className="text-sm text-[#A1A1AA]">Social sign-in is unavailable on this server.</p>}
        </section>
      </div>
      )}

      {/* Sign Out Confirmation Modal */}
      <Modal
        isOpen={showLogoutConfirm}
        onClose={() => !signingOut && setShowLogoutConfirm(false)}
        ariaLabel="Confirm sign out"
        maxWidthClass="max-w-sm"
      >
        <div className="bg-[#181A20] border border-[#2C303A] rounded-xl p-5 w-full shadow-2xl space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-[#F87171]/10 border border-[#F87171]/30 flex items-center justify-center text-[#F87171] shrink-0">
              <LogOut className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#F4F4F5]">
                Sign out of Evermore?
              </h3>
              <p className="text-[11px] text-[#A1A1AA]">
                You will be disconnected from your session
              </p>
            </div>
          </div>

          <p className="text-xs text-[#A1A1AA] leading-relaxed">
            Any open workspace or match session in this browser will end, and you will need to sign back in to continue.
          </p>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={signingOut}
              onClick={() => setShowLogoutConfirm(false)}
              className="px-3.5 py-1.5 bg-[#1F222B] hover:bg-[#2C303A] text-[#F4F4F5] text-xs font-medium rounded-lg border border-[#2C303A] transition disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={signingOut}
              onClick={handleLogout}
              className="px-3.5 py-1.5 bg-[#F87171] hover:bg-[#EF4444] text-[#0D0E12] text-xs font-semibold rounded-lg transition flex items-center gap-1.5 disabled:opacity-50"
            >
              {signingOut && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </Modal>
    </AppLayout>
  );
};

export default ProfilePage;
