import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ApiError, apiRequest, onSessionExpired, refreshSession } from "../api/client";
import { AuthContext, type OAuthProvider } from "./auth-context";
import type { User } from "../types";

interface AuthSession {
  user: User | null;
  canRefresh: boolean;
  providers: OAuthProvider[];
}

async function loadSession(signal?: AbortSignal) {
  const session = await apiRequest<AuthSession>("/api/auth/session", { signal });
  if (!session.user && session.canRefresh && await refreshSession()) {
    return apiRequest<AuthSession>("/api/auth/session", { signal });
  }
  return session;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState("");
  const [providers, setProviders] = useState<OAuthProvider[]>([]);

  const refreshUser = useCallback((signal?: AbortSignal) => {
    return loadSession(signal).then(session => {
      if (signal?.aborted) return;
      setUser(session.user);
      setProviders(session.providers);
      setSessionError("");
    }, error => {
      if (!signal?.aborted) setSessionError(error instanceof ApiError ? error.message : "Could not check your session. Try again.");
    }).finally(() => {
      if (!signal?.aborted) setLoading(false);
    });
  }, []);

  function retrySession() {
    setLoading(true);
    void refreshUser();
  }

  useEffect(() => {
    localStorage.removeItem("evermore_token");
    const removeListener = onSessionExpired(() => setUser(null));
    const controller = new AbortController();
    void refreshUser(controller.signal);
    return () => { controller.abort(); removeListener(); };
  }, [refreshUser]);

  async function login(identifier: string, password: string) {
    const { user } = await apiRequest<{ user: User }>("/api/auth/login", {
      method: "POST", body: JSON.stringify({ identifier, password }),
    });
    setUser(user);
    setSessionError("");
  }

  async function register(username: string, email: string, password: string, name?: string) {
    const { user } = await apiRequest<{ user: User }>("/api/auth/register", {
      method: "POST", body: JSON.stringify({ username, email, password, name }),
    });
    setUser(user);
    setSessionError("");
  }

  async function logout() {
    await apiRequest("/api/auth/logout", { method: "POST" });
    setUser(null);
  }

  return <AuthContext.Provider value={{ user, loading, sessionError, retrySession, providers, login, register, logout, refreshUser }}>
    {children}
  </AuthContext.Provider>;
}

