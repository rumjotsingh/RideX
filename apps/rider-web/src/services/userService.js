import { requestJson } from "./http.js";

const API_URL = import.meta.env.VITE_USER_SERVICE_URL || "http://localhost:3001";

export function getMyProfile(token) {
  return requestJson(API_URL, "/users/me", { token });
}

export function updateMyProfile(token, changes) {
  return requestJson(API_URL, "/users/me", {
    method: "PATCH",
    token,
    body: JSON.stringify(changes)
  });
}
