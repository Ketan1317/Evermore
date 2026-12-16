import React, { useState, useEffect, useRef, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/auth-context";
import { useTheme } from "../context/theme-context";
import { UserAvatar } from "./UserAvatar";
import { BrandLogo } from "./BrandLogo";
import { Modal } from "./Modal";
import { toast } from "sonner";
import {
  BookOpen, Shield,
  Code2,
  Swords,
  User,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Coins,
  Zap,
  Menu,
  X,
  Loader2,
  Sun,
  Moon,
} from "lucide-react";

const SIDEBAR_MIN_WIDTH = 180;
const SIDEBAR_MAX_WIDTH = 320;
const SIDEBAR_DEFAULT_WIDTH = 240;
const SIDEBAR_COLLAPSED_WIDTH = 64;

interface AppLayoutProps {
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    const saved = Number(localStorage.getItem("evermore_sidebar_width"));
    if (Number.isFinite(saved) && saved >= SIDEBAR_MIN_WIDTH && saved <= SIDEBAR_MAX_WIDTH) {
      return saved;
    }
    return SIDEBAR_DEFAULT_WIDTH;
  });
  const [isResizing, setIsResizing] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const resizingRef = useRef(false);

  const startResizing = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    resizingRef.current = true;
    setIsResizing(true);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  }, []);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!resizingRef.current) return;
      const nextX = e.clientX;
      if (nextX < 110) {
        setCollapsed(true);
        return;
      }
      setCollapsed(false);
      const clamped = Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, nextX));
      setSidebarWidth(clamped);
      localStorage.setItem("evermore_sidebar_width", String(clamped));
    };

    const handleMouseUp = () => {
      if (!resizingRef.current) return;
      resizingRef.current = false;
      setIsResizing(false);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  const handleLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not sign out. Try again.");
    } finally {
      setSigningOut(false);
    }
  };

  const navigationItems = [
    { label: "Practice", path: "/practice", icon: BookOpen },
    { label: "1v1 Arena", path: "/battles", icon: Swords },
    { label: "Workspaces", path: "/collaborative", icon: Code2 },
    { label: "Profile", path: "/profile", icon: User },
    ...(user?.role === "ADMIN" || user?.role === "SETTER" ? [{ label: "Authoring", path: "/admin", icon: Shield }] : []),
  ];

  return (
    <div className="min-h-screen bg-[#0D0E12] text-[#F4F4F5] flex flex-col md:flex-row font-sans antialiased selection:bg-[#4776F5]/25 selection:text-[#F4F4F5]">
      {/* Mobile Top Header */}
      <header className="md:hidden h-14 bg-[#101116] border-b border-[#2C303A] px-4 flex items-center justify-between sticky top-0 z-40">
        <button
          type="button"
          onClick={() => navigate("/")}
          aria-label="Evermore home"
          className="flex items-center"
        >
          <BrandLogo variant="full" size="md" />
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="h-8 w-8 flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] rounded-lg hover:bg-[#1F222B] transition"
          >
            {theme === "dark" ? <Sun className="w-4 h-4 text-[#FBBF24]" /> : <Moon className="w-4 h-4 text-[#4776F5]" />}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
            className="h-8 w-8 flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] rounded-lg hover:bg-[#1F222B] transition"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          aria-hidden="true"
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-black/60 z-30 md:hidden"
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        aria-label="Primary navigation"
        style={{ "--sidebar-w": `${collapsed ? SIDEBAR_COLLAPSED_WIDTH : sidebarWidth}px`, } as React.CSSProperties}
        className={`${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        } fixed md:sticky top-0 left-0 h-screen z-40 bg-[#101116] border-r border-[#2C303A]/70 ${
          isResizing ? "transition-none" : "transition-all duration-200"
        } flex flex-col justify-between w-64 md:w-[var(--sidebar-w)] shrink-0`}
      >
        <div className="flex flex-col min-w-0">
          {/* Clean Brand Header */}
          <div className="h-14 px-4 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => navigate("/")}
              aria-label="Evermore home"
              className={`flex items-center transition-opacity hover:opacity-90 min-w-0 ${
                collapsed ? "mx-auto" : ""
              }`}
            >
              <BrandLogo variant={collapsed ? "mark" : "full"} size="md" />
            </button>

            {!collapsed && (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                className="hidden md:flex h-7 w-7 rounded-md text-[#71717A] hover:text-[#F4F4F5] hover:bg-[#181A20] items-center justify-center transition shrink-0"
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {collapsed && (
            <div className="hidden md:flex justify-center pb-2">
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                aria-label="Expand sidebar"
                title="Expand sidebar"
                className="h-7 w-7 rounded-md text-[#71717A] hover:text-[#F4F4F5] hover:bg-[#181A20] flex items-center justify-center transition"
              >
                <PanelLeftOpen className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Compact Coins & ELO Pill */}
          {user && !collapsed && (
            <div className="mx-3 mb-2 px-3 py-1.5 rounded-lg bg-[#181A20]/80 border border-[#2C303A]/50 flex items-center justify-between text-[11px] font-mono">
              <div className="flex items-center gap-1.5 text-[#FBBF24]">
                <Coins className="w-3.5 h-3.5 shrink-0" />
                <span>{user.coins}</span>
              </div>
              <span className="text-[#2C303A]">|</span>
              <div className="flex items-center gap-1.5 text-[var(--accent-readable)]">
                <Zap className="w-3.5 h-3.5 shrink-0" />
                <span>{user.rating} ELO</span>
              </div>
            </div>
          )}

          {/* Navigation Links */}
          <nav className="px-3 py-1.5 space-y-1">
            {navigationItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.path === "/"
                  ? location.pathname === "/"
                  : location.pathname.startsWith(item.path);

              return (
                <button
                  key={item.path}
                  onClick={() => {
                    navigate(item.path);
                    setMobileMenuOpen(false);
                  }}
                  title={collapsed ? item.label : undefined}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition ${
                    isActive
                      ? "bg-[#242B50]/85 text-[#F4F4F5]"
                      : "text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#181A20]"
                  } ${collapsed ? "justify-center" : "justify-start"}`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? "text-[#4776F5]" : "text-[#71717A]"
                    }`}
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer: Theme Switcher & User Account */}
        <div className="p-3 border-t border-[#2C303A]/50 space-y-1">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={collapsed ? (theme === "dark" ? "Light mode" : "Dark mode") : undefined}
            className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#181A20] transition ${
              collapsed ? "justify-center" : "justify-start"
            }`}
          >
            {theme === "dark" ? (
              <Sun className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-[#4776F5] shrink-0" />
            )}
            {!collapsed && <span className="truncate">{theme === "dark" ? "Light mode" : "Dark mode"}</span>}
          </button>

          {user && (
            <>
              <button
                type="button"
                onClick={() => {
                  navigate("/profile");
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-[#181A20] text-left transition ${
                  collapsed ? "justify-center" : ""
                }`}
                title={collapsed ? `${user.username} (Profile)` : undefined}
              >
                <UserAvatar
                  src={user.avatarUrl}
                  username={user.username}
                  className="h-7 w-7 rounded-md bg-[#1F222B] text-[var(--accent-readable)] font-bold flex items-center justify-center shrink-0 text-xs overflow-hidden"
                />

                {!collapsed && (
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-xs text-[#F4F4F5] truncate">
                      {user.username}
                    </div>
                    <div className="text-[10px] text-[#A1A1AA] truncate">
                      View profile
                    </div>
                  </div>
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowLogoutConfirm(true)}
                disabled={signingOut}
                aria-label="Sign out"
                title={collapsed ? "Sign out" : undefined}
                className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#A1A1AA] hover:text-[#F87171] hover:bg-[#F87171]/10 disabled:opacity-50 transition ${
                  collapsed ? "justify-center" : "justify-start"
                }`}
              >
                {signingOut ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F87171] shrink-0" />
                ) : (
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                )}
                {!collapsed && <span>{signingOut ? "Signing out..." : "Sign out"}</span>}
              </button>
            </>
          )}
        </div>

        {/* Desktop Sidebar Left/Right Drag Resizer (180px - 320px) */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize sidebar"
          aria-valuemin={SIDEBAR_MIN_WIDTH}
          aria-valuemax={SIDEBAR_MAX_WIDTH}
          aria-valuenow={collapsed ? SIDEBAR_COLLAPSED_WIDTH : sidebarWidth}
          title="Drag to resize sidebar (double-click to reset)"
          onMouseDown={startResizing}
          onDoubleClick={() => {
            setCollapsed(false);
            setSidebarWidth(SIDEBAR_DEFAULT_WIDTH);
            localStorage.setItem("evermore_sidebar_width", String(SIDEBAR_DEFAULT_WIDTH));
          }}
          className="hidden md:flex absolute top-0 -right-1 bottom-0 w-2 cursor-col-resize items-center justify-center group z-50"
        >
          <div
            className={`w-0.5 h-full transition-colors ${
              isResizing
                ? "bg-[#4776F5]"
                : "bg-transparent group-hover:bg-[#4776F5]/70"
            }`}
          />
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-h-screen min-w-0 bg-[#0D0E12] relative overflow-x-hidden">
        {/* Subtle Blueish Ambient Top Light */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[420px]"
          style={{
            background:
              "radial-gradient(ellipse 75% 50% at 50% 0%, rgba(71, 118, 245, 0.12), transparent 72%)",
          }}
        />
        <div className="relative z-10 flex-1 flex flex-col">
          {children}
        </div>
      </div>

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
    </div>
  );
};
