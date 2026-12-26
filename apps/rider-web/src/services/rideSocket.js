import { io } from "socket.io-client";

const API_URL = import.meta.env.VITE_API_GATEWAY_URL || "http://localhost:3000";

export function connectRideSocket(token) {
  return io(API_URL, { auth: { token } });
}
