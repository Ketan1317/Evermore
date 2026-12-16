export const API_URL = (import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? "http://localhost:3000" : window.location.origin)).replace(/\/$/, "");

let refreshRequest: Promise<boolean> | undefined;
const sessionEvents = new EventTarget();

export function onSessionExpired(listener: () => void) {
  sessionEvents.addEventListener("expired", listener);
  return () => sessionEvents.removeEventListener("expired", listener);
}

export function refreshSession() {
  refreshRequest ??= fetch(API_URL + "/api/auth/refresh", {
    method: "POST",
    credentials: "include",
    signal: AbortSignal.timeout(15_000),
  }).then(async response => {
    if (response.ok) return true;
    if (response.status === 401) {
      const session = await apiRequest<{ user: unknown }>("/api/auth/session", {}, false);
      if (session.user) return true;
      sessionEvents.dispatchEvent(new Event("expired"));
      return false;
    }
    throw new ApiError("Could not restore your session. Try again.", response.status);
  }).catch(error => {
    if (error instanceof ApiError) throw error;
    throw new ApiError("Could not restore your session. Check your connection and try again.");
  }).finally(() => { refreshRequest = undefined; });
  return refreshRequest;
}

export class ApiError extends Error {
  readonly status?: number;
  readonly requestId?: string;

  constructor(message: string, status?: number, requestId?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.requestId = requestId;
  }
}

export async function apiRequest<T = unknown>(endpoint: string, options: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(options.headers);
  if (typeof options.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const timeout = AbortSignal.timeout(endpoint.endsWith("/run") ? 175_000 : 30_000);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  let response: Response;
  try {
    response = await fetch(API_URL + endpoint, { ...options, headers, signal, credentials: "include" });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new ApiError(timeout.aborted
      ? "The request timed out. Try again."
      : "Could not reach Evermore. Check your connection and try again.");
  }
  if (response.status === 401 && retry && !endpoint.startsWith("/api/auth/") && await refreshSession()) {
    return apiRequest<T>(endpoint, options, false);
  }
  if (!response.ok) {
    const data: { message?: unknown } | null = await response.json().catch(() => null);
    const messages: Record<number, string> = {
      401: "Sign in to continue.",
      403: "You don’t have access to this action.",
      404: "This item could not be found.",
      429: "Too many requests. Wait a moment and try again.",
      503: "This service is temporarily unavailable. Try again shortly.",
    };
    const message = typeof data?.message === "string" && data.message.trim() ? data.message : messages[response.status];
    throw new ApiError(message || "The request could not be completed.",
      response.status, response.headers.get("X-Request-Id") ?? undefined);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

