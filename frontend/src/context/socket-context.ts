import { createContext, useContext } from "react";
import type { Socket } from "socket.io-client";

export const SocketContext = createContext<{ socket: Socket | null; connected: boolean }>({
  socket: null, connected: false,
});

export function useSocket() {
  return useContext(SocketContext);
}

