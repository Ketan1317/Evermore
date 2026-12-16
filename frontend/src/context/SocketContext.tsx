import { useEffect, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { API_URL, refreshSession } from "../api/client";
import { SocketContext } from "./socket-context";
import { useAuth } from "./auth-context";

export function SocketProvider({ children }: { children: ReactNode }) {
  const userId = useAuth().user?.id;
  const [connection, setConnection] = useState<{ userId: string; socket: Socket; connected: boolean } | null>(null);
  useEffect(() => {
    if (!userId) return;
    const socket = io(API_URL, { withCredentials: true, autoConnect: false,
      transports: import.meta.env.PROD ? ["websocket"] : ["polling", "websocket"],
    });
    let disposed = false;
    function update(connected: boolean) {
      if (!disposed && userId) setConnection({ userId, socket, connected });
    }
    function reconnect() {
      update(false);
      void refreshSession().then(refreshed => {
        if (refreshed && !disposed) socket.connect();
      }, () => update(false));
    }
    socket.on("connect", () => update(true));
    socket.on("disconnect", reason => {
      if (reason === "io server disconnect") reconnect();
      else update(false);
    });
    socket.on("connect_error", error => {
      if (error.message.startsWith("Authentication")) reconnect();
      else update(false);
    });
    socket.connect();
    return () => { disposed = true; socket.disconnect(); };
  }, [userId]);

  const value = connection?.userId === userId && connection ? connection : { socket: null, connected: false };
  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

