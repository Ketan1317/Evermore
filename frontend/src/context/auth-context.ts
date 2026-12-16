import { createContext, useContext } from "react";
import type { User } from "../types";

export type OAuthProvider = "google" | "github";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  sessionError: string;
  retrySession: () => void;
  providers: OAuthProvider[];
  login: (identifier: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string, name?: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("AuthProvider is required");
  return auth;
}

