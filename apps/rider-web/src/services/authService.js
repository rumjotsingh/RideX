import { requestJson } from "./http.js";

const API_URL = import.meta.env.VITE_API_GATEWAY_URL || "http://localhost:3000";

export function sendOtp(phone) {
  return requestJson(API_URL, "/auth/send-otp", {
    method: "POST",
    body: JSON.stringify({ phone })
  });
}

export function verifyOtp(phone, otp) {
  return requestJson(API_URL, "/auth/verify-otp", {
    method: "POST",
    body: JSON.stringify({ phone, otp })
  });
}

export function logout(token) {
  return requestJson(API_URL, "/auth/logout", {
    method: "POST",
    token
  });
}
