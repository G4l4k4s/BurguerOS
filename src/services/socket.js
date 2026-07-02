// Cliente Socket.io para comunicación en tiempo real con el servidor
// Usa WebSocket como transporte principal con fallback a polling HTTP

import { io } from "socket.io-client";

// URL del servidor Socket.io, configurable via VITE_SOCKET_URL en .env
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:3001";

let socket = null;

/** Conecta al servidor Socket.io y retorna la instancia del socket
 * Si ya existe una conexión activa, la reusa en lugar de crear una nueva
 */
export function connectSocket() {
  if (socket?.connected) return socket;

  socket = io(SOCKET_URL, {
    transports: ["websocket", "polling"],
  });

  return socket;
}

/** Desconecta el socket y limpia la referencia */
export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
