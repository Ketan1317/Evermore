import React, { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route, Navigate, useSearchParams } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider } from "./context/AuthContext";
import { useAuth } from "./context/auth-context";
import { SocketProvider } from "./context/SocketContext";
import { ThemeProvider } from "./context/ThemeContext";
import { useTheme } from "./context/theme-context";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { BrandLogo } from "./components/BrandLogo";
import { RequestFeedback } from "./components/RequestFeedback";
import { authRedirect } from "./utils/oauth";
import { Loader2 } from "lucide-react";

const LobbyPage = lazy(() => import("./pages/LobbyPage").then((m) => ({ default: m.LobbyPage })));
const AuthPage = lazy(() => import("./pages/AuthPage").then((m) => ({ default: m.AuthPage })));
const CollaborativeHubPage = lazy(() =>
  import("./pages/CollaborativeHubPage").then((m) => ({ default: m.CollaborativeHubPage })),
);
const BattleHubPage = lazy(() =>
  import("./pages/BattleHubPage").then((m) => ({ default: m.BattleHubPage })),
);
const WorkspacePage = lazy(() =>
  import("./pages/WorkspacePage").then((m) => ({ default: m.WorkspacePage })),
);
const BattlePage = lazy(() =>
  import("./pages/BattlePage").then((m) => ({ default: m.BattlePage })),
);
const ProfilePage = lazy(() =>
  import("./pages/ProfilePage").then((m) => ({ default: m.ProfilePage })),
);

const PracticeCatalog = lazy(() => import("./pages/PracticePages").then(module => ({ default: module.PracticeCatalog })));
const PracticeProblem = lazy(() => import("./pages/PracticePages").then(module => ({ default: module.PracticeProblem })));
const AdminPage = lazy(() => import("./pages/AdminPage").then(module => ({ default: module.AdminPage })));


const PageFallback: React.FC = () => (
  <div className="min-h-screen bg-[#0D0E12] flex flex-col items-center justify-center text-[#A1A1AA] gap-4">
    <BrandLogo variant="mark" size="lg" />
    <div className="flex items-center gap-2">
      <Loader2 className="w-4 h-4 animate-spin text-[#4776F5]" />
      <span className="text-xs font-mono text-[#71717A]">Loading page…</span>
    </div>
  </div>
);

const OAuthSuccessHandler: React.FC = () => {
  const { user, loading, sessionError, retrySession } = useAuth();
  const [params] = useSearchParams();
  const destination = authRedirect(params.get("redirect"));
  const mode = params.get("mode") === "signup" ? "signup" : "signin";
  if (!loading && !sessionError) {
    const retry = new URLSearchParams({ error: "oauth-session", redirect: destination });
    return <Navigate to={user ? destination : `/${mode}?${retry}`} replace />;
  }

  return (
    <div className="min-h-screen bg-[#0D0E12] flex flex-col items-center justify-center text-[#F4F4F5] gap-4">
      <BrandLogo variant="mark" size="lg" />
      {sessionError && !loading
        ? <RequestFeedback label="Completing sign-in…" error={sessionError} retry={retrySession} />
        : <div className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 text-[#4776F5] animate-spin" />
            <p className="text-xs font-medium text-[#A1A1AA]">Completing sign-in…</p>
          </div>}
    </div>
  );
};

const AppRoutes: React.FC = () => {
  const { theme } = useTheme();

  return (
    <BrowserRouter>
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/" element={<LobbyPage />} />
          <Route path="/signin" element={<AuthPage initialMode="signin" />} />
          <Route path="/signup" element={<AuthPage initialMode="signup" />} />
          <Route
            path="/battles"
            element={
              <ProtectedRoute>
                <BattleHubPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/battle/:battleId"
            element={
              <ProtectedRoute>
                <BattlePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/collaborative"
            element={
              <ProtectedRoute>
                <CollaborativeHubPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/workspace/:roomId"
            element={
              <ProtectedRoute>
                <WorkspacePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route path="/practice" element={<ProtectedRoute><PracticeCatalog /></ProtectedRoute>} />
          <Route path="/practice/:problemId" element={<ProtectedRoute><PracticeProblem /></ProtectedRoute>} />
          <Route path="/admin" element={<ProtectedRoute><AdminPage /></ProtectedRoute>} />
          <Route path="/oauth/success" element={<OAuthSuccessHandler />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <Toaster
        position="bottom-right"
        richColors
        closeButton
        theme={theme}
        toastOptions={{
          style:
            theme === "light"
              ? {
                  background: "#FFFFFF",
                  borderColor: "#CBD5E1",
                  color: "#0D0E12",
                }
              : {
                  background: "#181A20",
                  borderColor: "#2C303A",
                  color: "#F4F4F5",
                },
        }}
      />
    </BrowserRouter>
  );
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <AuthProvider>
        <SocketProvider>
          <AppRoutes />
        </SocketProvider>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;
