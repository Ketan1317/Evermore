import React, { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth, type OAuthProvider } from "../context/auth-context";
import { useTheme } from "../context/theme-context";
import { BrandLogo } from "../components/BrandLogo";
import { LoadingLabel, RequestFeedback } from "../components/RequestFeedback";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Code2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Moon,
  Sun,
  Swords,
  Trophy,
  User,
} from "lucide-react";
import { toast } from "sonner";

import { API_URL } from "../api/client";
import { authRedirect, oauthMessage } from "../utils/oauth";

type AuthMode = "signin" | "signup";

interface AuthPageProps {
  initialMode?: "signin" | "signup";
}

interface FieldErrors {
  identifier?: string;
  username?: string;
  email?: string;
  password?: string;
}

const GitHubMark: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current shrink-0" aria-hidden="true">
    <path d="M12 1.27a11 11 0 00-3.48 21.46c.55.09.73-.24.73-.53v-1.85c-3.03.66-3.67-1.45-3.67-1.45-.5-1.26-1.21-1.6-1.21-1.6-.99-.68.07-.67.07-.67 1.1.08 1.67 1.13 1.67 1.13.97 1.67 2.55 1.19 3.17.91.1-.7.38-1.19.69-1.46-2.42-.27-4.96-1.21-4.96-5.38 0-1.19.42-2.16 1.12-2.92-.11-.28-.49-1.39.11-2.89 0 0 .92-.29 3 1.12a10.42 10.42 0 015.46 0c2.08-1.41 3-1.12 3-1.12.6 1.5.22 2.61.11 2.89.7.76 1.12 1.73 1.12 2.92 0 4.18-2.55 5.1-4.98 5.37.39.34.74 1.01.74 2.04v3.02c0 .29.19.63.74.52A11 11 0 0012 1.27z" />
  </svg>
);

const GoogleMark: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);

const socialProviders = [
  { id: "google", name: "Google", Icon: GoogleMark },
  { id: "github", name: "GitHub", Icon: GitHubMark },
] as const;

export const AuthPage: React.FC<AuthPageProps> = ({ initialMode = "signin" }) => {
  const { user, loading: authInitialLoading, sessionError, retrySession, providers, login, register } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const mode = initialMode;
  const [showPassword, setShowPassword] = useState(false);

  // Sign In fields
  const [identifier, setIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Sign Up fields
  const [regUsername, setRegUsername] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regName, setRegName] = useState("");
  const [regPassword, setRegPassword] = useState("");

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [authError, setAuthError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<OAuthProvider | null>(null);

  const redirectParam = searchParams.get("redirect");
  const from = (location.state as { from?: { pathname?: string; search?: string; hash?: string } } | null)?.from;
  const redirectTarget = authRedirect(redirectParam ?? (from?.pathname ? from.pathname + (from.search ?? "") + (from.hash ?? "") : null));

  const oauthError = oauthMessage(searchParams.get("error"));
  const displayedError = authError || oauthError;
  const unavailableProviders = socialProviders.filter(({ id }) => !providers.includes(id)).map(({ name }) => name);

  useEffect(() => {
    const restored = (event: PageTransitionEvent) => { if (event.persisted) setOauthLoading(null); };
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, []);

  if (authInitialLoading) {
    return (
      <div className="min-h-screen bg-[#0D0E12] flex flex-col items-center justify-center text-[#A1A1AA] gap-4">
        <BrandLogo variant="mark" size="lg" />
        <LoadingLabel>Restoring your session…</LoadingLabel>
      </div>
    );
  }

  if (user) {
    return <Navigate to={redirectTarget} replace />;
  }

  const buildModeUrl = (target: AuthMode) => {
    const params = new URLSearchParams();
    if (redirectParam) params.set("redirect", redirectParam);
    const qs = params.toString();
    return qs ? `/${target}?${qs}` : `/${target}`;
  };

  const switchMode = (nextMode: AuthMode) => {
    setAuthError("");
    setFieldErrors({});
    setShowPassword(false);
    navigate(buildModeUrl(nextMode), { replace: true, state: location.state });
  };

  const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: FieldErrors = {};
    if (!identifier.trim()) {
      errors.identifier = "Enter your email address or username.";
    }
    if (!loginPassword) {
      errors.password = "Enter your password.";
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setAuthError("");
    setSubmitting(true);
    try {
      await login(identifier.trim(), loginPassword);
      toast.success("Welcome back to Evermore.");
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Incorrect credentials. Please try again.";
      setAuthError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: FieldErrors = {};
    const trimmedUser = regUsername.trim();
    const trimmedEmail = regEmail.trim();

    if (trimmedUser.length < 3) {
      errors.username = "Username must be at least 3 characters.";
    } else if (!/^[a-zA-Z0-9_]+$/.test(trimmedUser)) {
      errors.username = "Use only letters, numbers, and underscores.";
    }

    if (!isValidEmail(trimmedEmail)) {
      errors.email = "Enter a valid email address.";
    }

    if (regPassword.length < 8) {
      errors.password = "Password must be at least 8 characters.";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setAuthError("");
    setSubmitting(true);
    try {
      await register(trimmedUser, trimmedEmail, regPassword, regName.trim() || undefined);
      toast.success("Account ready. Welcome to Evermore.");
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to create account. Please review your details.";
      setAuthError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const panelHeadline =
    mode === "signup"
      ? "Code together. Compete at your peak."
      : "Pick up right where you left off.";

  const panelDescription =
    mode === "signup"
      ? "Create your account to pair-program with live teammates, sketch architectures, and test your speed in 1v1 coding duels."
      : "Pick up where you left off in Practice, the Arena, or a shared workspace.";

  const formTitle = mode === "signup" ? "Create your account" : "Sign in to Evermore";

  const formSubtitle =
    mode === "signup"
      ? "Start collaborating and competing in under a minute."
      : "Welcome back. Choose a sign-in method below.";

  const inputBaseClass =
    "w-full h-9 bg-[#0D0E12] border rounded-lg text-xs text-[#F4F4F5] placeholder-[#71717A] focus:outline-none focus:ring-2 focus:ring-[#4776F5]/15 transition";

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-[#0D0E12] text-[#F4F4F5] flex font-sans">
      {/* Left Branded Visual Panel (Desktop Split View) */}
      <aside className="hidden lg:flex lg:w-[46%] xl:w-[48%] lg:h-screen bg-[#101116] border-r border-[#2C303A] p-8 xl:p-10 flex-col justify-between relative overflow-hidden">
        {/* Subtle Blueish Ambient Light */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-90"
          style={{
            background:
              "radial-gradient(circle at 14% 14%, rgba(71, 118, 245, 0.18), transparent 52%), radial-gradient(circle at 86% 86%, rgba(59, 99, 217, 0.09), transparent 48%)",
          }}
        />

        {/* Brand Logo */}
        <div className="relative z-10 flex items-center">
          <Link to="/" aria-label="Evermore home" className="inline-flex items-center transition-opacity hover:opacity-90">
            <BrandLogo variant="full" size="lg" />
          </Link>
        </div>

        {/* Center Branded Narrative & Miniature Showcase */}
        <div className="relative z-10 max-w-md space-y-6 my-auto py-2">
          <div key={mode} className="space-y-2.5 animate-auth-enter">
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#242B50] border border-[#4776F5]/35 text-[10px] font-mono font-semibold uppercase tracking-wider text-[#4776F5]">
              Collaborative Coding & 1v1 Arena
            </span>
            <h1 className="text-3xl xl:text-4xl font-extrabold text-[#F4F4F5] tracking-tight leading-tight">
              {panelHeadline}
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">
              {panelDescription}
            </p>
          </div>

          {/* Clean Product Capabilities Card */}
          <div className="rounded-2xl border border-[#2C303A] bg-[#181A20]/90 p-4 space-y-3 shadow-lg">
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-lg bg-[#FBBF24]/10 border border-[#FBBF24]/25 flex items-center justify-center text-[#FBBF24] shrink-0">
                <Swords className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-[#F4F4F5]">
                  Head-to-Head 1v1 Duels
                </div>
                <div className="text-[11px] text-[#A1A1AA]">
                  Timed algorithmic matches with instant verification and coin stakes.
                </div>
              </div>
            </div>

            <div className="border-t border-[#2C303A]/70 pt-3 flex items-center gap-3">
              <div className="h-8 w-8 rounded-lg bg-[#4776F5]/10 border border-[#4776F5]/25 flex items-center justify-center text-[#4776F5] shrink-0">
                <Code2 className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-[#F4F4F5]">
                  Live Shared Workspaces
                </div>
                <div className="text-[11px] text-[#A1A1AA]">
                  Multi-cursor code editing, interactive whiteboard, and AI assistance.
                </div>
              </div>
            </div>

            <div className="border-t border-[#2C303A]/70 pt-3 flex items-center gap-3">
              <div className="h-8 w-8 rounded-lg bg-[#4776F5]/10 border border-[#4776F5]/25 flex items-center justify-center text-[#4776F5] shrink-0">
                <Trophy className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-[#F4F4F5]">
                  Coding Practice
                </div>
                <div className="text-[11px] text-[#A1A1AA]">
                  Run examples and submit your solutions for judging.
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Languages Summary */}
        <div className="relative z-10 flex items-center justify-between text-[11px] font-mono text-[#71717A]">
          <span>Python · JavaScript · TypeScript · C++ · Java · Go · C</span>
          <span className="text-[#A1A1AA]">7 Languages Ready</span>
        </div>
      </aside>

      {/* Right Authentication Form Panel */}
      <main className="flex-1 flex flex-col min-h-screen lg:min-h-0 lg:h-screen px-5 sm:px-8 py-4 bg-[#0D0E12] relative overflow-y-auto lg:overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[420px]"
          style={{
            background:
              "radial-gradient(ellipse 70% 55% at 50% 0%, rgba(71, 118, 245, 0.12), transparent 72%)",
          }}
        />
        {/* Top Utility Header (Single Back to Home link + Theme Toggle) */}
        <div className="relative z-10 flex items-center justify-between max-w-4xl w-full mx-auto shrink-0">
          <div className="flex items-center gap-3">
            <Link to="/" aria-label="Evermore home" className="inline-flex items-center lg:hidden">
              <BrandLogo variant="mark" size="md" />
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#181A20] border border-transparent hover:border-[#2C303A] transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to home</span>
            </Link>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="h-8 w-8 flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] bg-[#181A20] hover:bg-[#1F222B] border border-[#2C303A] rounded-lg transition"
          >
            {theme === "dark" ? (
              <Sun className="w-4 h-4 text-[#FBBF24]" />
            ) : (
              <Moon className="w-4 h-4 text-[#4776F5]" />
            )}
          </button>
        </div>

        {/* Centered Elevated Form Card */}
        <div className="relative z-10 flex-1 flex items-center justify-center py-2">
          <div className="w-full max-w-[420px] bg-[#181A20] border border-[#2C303A] rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4">
            {/* Segmented Switcher (Sign In / Sign Up) */}
            <div
              role="tablist"
              aria-label="Account mode"
              className="grid grid-cols-2 p-1 rounded-xl bg-[#0D0E12] border border-[#2C303A]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "signin"}
                onClick={() => switchMode("signin")}
                className={`py-1.5 text-xs font-semibold rounded-lg transition ${
                  mode === "signin"
                    ? "bg-[#242B50] text-[#F4F4F5] border border-[#4776F5]/45 shadow-sm"
                    : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "signup"}
                onClick={() => switchMode("signup")}
                className={`py-1.5 text-xs font-semibold rounded-lg transition ${
                  mode === "signup"
                    ? "bg-[#242B50] text-[#F4F4F5] border border-[#4776F5]/45 shadow-sm"
                    : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                }`}
              >
                Sign Up
              </button>
            </div>

            {/* Animated Form Body */}
            <div key={mode} className="space-y-4 animate-auth-enter">
              <div className="space-y-0.5">
                <h2 className="text-lg sm:text-xl font-bold text-[#F4F4F5] tracking-tight">
                  {formTitle}
                </h2>
                <p className="text-xs text-[#A1A1AA] leading-relaxed">
                  {formSubtitle}
                </p>
              </div>

              {/* Error Alert */}
              {sessionError && !displayedError && <RequestFeedback label="Checking your session…" error={sessionError} retry={retrySession} />}
              {displayedError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-[#F87171]/10 border border-[#F87171]/35 text-xs text-[#F87171] flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{displayedError}</span>
                </div>
              )}

              {/* Sign In Form */}
              {mode === "signin" && (
                <form onSubmit={handleSignInSubmit} noValidate className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="signin-identifier"
                      className="block text-xs font-medium text-[#F4F4F5]"
                    >
                      Email or username
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="signin-identifier"
                        type="text"
                        autoComplete="username"
                        placeholder="alex_dev or alex@example.com"
                        value={identifier}
                        onChange={(e) => {
                          setIdentifier(e.target.value);
                          if (fieldErrors.identifier) {
                            setFieldErrors((prev) => ({ ...prev, identifier: undefined }));
                          }
                        }}
                        aria-invalid={Boolean(fieldErrors.identifier)}
                        className={`${inputBaseClass} pl-9 pr-3 ${
                          fieldErrors.identifier
                            ? "border-[#F87171] focus:border-[#F87171]"
                            : "border-[#2C303A] focus:border-[#4776F5]"
                        }`}
                      />
                    </div>
                    {fieldErrors.identifier && (
                      <p className="text-[11px] text-[#F87171]">{fieldErrors.identifier}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="signin-password"
                      className="block text-xs font-medium text-[#F4F4F5]"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="signin-password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        placeholder="Enter your password"
                        value={loginPassword}
                        onChange={(e) => {
                          setLoginPassword(e.target.value);
                          if (fieldErrors.password) {
                            setFieldErrors((prev) => ({ ...prev, password: undefined }));
                          }
                        }}
                        aria-invalid={Boolean(fieldErrors.password)}
                        className={`${inputBaseClass} pl-9 pr-10 ${
                          fieldErrors.password
                            ? "border-[#F87171] focus:border-[#F87171]"
                            : "border-[#2C303A] focus:border-[#4776F5]"
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#A1A1AA] hover:text-[#F4F4F5] rounded transition"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {fieldErrors.password && (
                      <p className="text-[11px] text-[#F87171]">{fieldErrors.password}</p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || Boolean(oauthLoading)}
                    className="w-full h-9 px-4 bg-[#345AC7] hover:bg-[#2E50B3] disabled:opacity-50 text-white font-semibold text-xs rounded-lg shadow-sm transition flex items-center justify-center gap-2"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Signing in...</span>
                      </>
                    ) : (
                      <>
                        <span>Sign In</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {/* Sign Up Form */}
              {mode === "signup" && (
                <form onSubmit={handleSignUpSubmit} noValidate className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="signup-username"
                        className="block text-xs font-medium text-[#F4F4F5]"
                      >
                        Username
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="signup-username"
                          type="text"
                          autoComplete="username"
                          placeholder="alex_dev"
                          value={regUsername}
                          onChange={(e) => {
                            setRegUsername(e.target.value);
                            if (fieldErrors.username) {
                              setFieldErrors((prev) => ({ ...prev, username: undefined }));
                            }
                          }}
                          aria-invalid={Boolean(fieldErrors.username)}
                          className={`${inputBaseClass} pl-9 pr-3 ${
                            fieldErrors.username
                              ? "border-[#F87171] focus:border-[#F87171]"
                              : "border-[#2C303A] focus:border-[#4776F5]"
                          }`}
                        />
                      </div>
                      {fieldErrors.username && (
                        <p className="text-[11px] text-[#F87171]">{fieldErrors.username}</p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="signup-name"
                        className="block text-xs font-medium text-[#F4F4F5]"
                      >
                        Full name <span className="text-[#71717A]">(optional)</span>
                      </label>
                      <input
                        id="signup-name"
                        type="text"
                        autoComplete="name"
                        placeholder="Alex Rivers"
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        className={`${inputBaseClass} px-3 border-[#2C303A] focus:border-[#4776F5]`}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="signup-email"
                      className="block text-xs font-medium text-[#F4F4F5]"
                    >
                      Email address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="signup-email"
                        type="email"
                        autoComplete="email"
                        placeholder="alex@example.com"
                        value={regEmail}
                        onChange={(e) => {
                          setRegEmail(e.target.value);
                          if (fieldErrors.email) {
                            setFieldErrors((prev) => ({ ...prev, email: undefined }));
                          }
                        }}
                        aria-invalid={Boolean(fieldErrors.email)}
                        className={`${inputBaseClass} pl-9 pr-3 ${
                          fieldErrors.email
                            ? "border-[#F87171] focus:border-[#F87171]"
                            : "border-[#2C303A] focus:border-[#4776F5]"
                        }`}
                      />
                    </div>
                    {fieldErrors.email && (
                      <p className="text-[11px] text-[#F87171]">{fieldErrors.email}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="signup-password"
                      className="block text-xs font-medium text-[#F4F4F5]"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="signup-password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="Minimum 8 characters"
                        value={regPassword}
                        onChange={(e) => {
                          setRegPassword(e.target.value);
                          if (fieldErrors.password) {
                            setFieldErrors((prev) => ({ ...prev, password: undefined }));
                          }
                        }}
                        aria-invalid={Boolean(fieldErrors.password)}
                        className={`${inputBaseClass} pl-9 pr-10 ${
                          fieldErrors.password
                            ? "border-[#F87171] focus:border-[#F87171]"
                            : "border-[#2C303A] focus:border-[#4776F5]"
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#A1A1AA] hover:text-[#F4F4F5] rounded transition"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {fieldErrors.password && (
                      <p className="text-[11px] text-[#F87171]">{fieldErrors.password}</p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || Boolean(oauthLoading)}
                    className="w-full h-9 px-4 bg-[#345AC7] hover:bg-[#2E50B3] disabled:opacity-50 text-white font-semibold text-xs rounded-lg shadow-sm transition flex items-center justify-center gap-2"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Creating account...</span>
                      </>
                    ) : (
                      <>
                        <span>Create Account</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </form>
              )}

              <div className="flex items-center gap-3 text-xs text-(--text-secondary)">
                <span aria-hidden="true" className="flex-1 border-t border-(--border-color)" />
                <span>or continue with</span>
                <span aria-hidden="true" className="flex-1 border-t border-(--border-color)" />
              </div>
              <div className="flex flex-wrap gap-2.5">
                {socialProviders.map(({ id, name, Icon }) => {
                  const available = providers.includes(id);
                  const pending = oauthLoading === id;
                  return (
                    <button key={id} type="button"
                      disabled={!available || submitting || Boolean(oauthLoading)}
                      aria-busy={pending}
                      title={available ? undefined : `${name} sign-in is unavailable`}
                      onClick={() => {
                        setOauthLoading(id);
                        const query = new URLSearchParams({ redirect: redirectTarget, mode });
                        window.location.assign(`${API_URL}/api/auth/${id}?${query}`);
                      }}
                      className="flex min-h-10 min-w-[9.5rem] flex-1 items-center justify-center gap-2 rounded-lg border border-(--border-color) bg-(--bg-main) px-3 text-xs font-semibold text-(--text-primary) transition enabled:hover:border-(--accent-primary) enabled:hover:bg-(--bg-elevated) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--accent-primary) disabled:opacity-55"
                    >
                      {pending ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" /> : <Icon />}
                      {pending ? `Opening ${name}…` : `Continue with ${name}`}
                    </button>
                  );
                })}
              </div>
              {unavailableProviders.length > 0 && !sessionError && (
                <p className="text-xs text-(--text-secondary)">{unavailableProviders.join(" and ")} sign-in is currently unavailable.</p>
              )}

              {/* Footer Switch Link */}
              <div className="pt-3 border-t border-[#2C303A] text-center text-xs text-[#A1A1AA]">
                {mode === "signin" ? (
                  <p>
                    New to Evermore?{" "}
                    <button
                      type="button"
                      onClick={() => switchMode("signup")}
                      className="text-[var(--accent-readable)] hover:underline font-medium"
                    >
                      Create an account
                    </button>
                  </p>
                ) : (
                  <p>
                    Already have an account?{" "}
                    <button
                      type="button"
                      onClick={() => switchMode("signin")}
                      className="text-[var(--accent-readable)] hover:underline font-medium"
                    >
                      Sign in
                    </button>
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default AuthPage;
