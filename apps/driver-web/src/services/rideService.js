import { requestJson } from "./http.js";

const API_URL = import.meta.env.VITE_API_GATEWAY_URL || "http://localhost:3000";

export function getRideHistory(token) {
  return requestJson(API_URL, "/rides/history", { token });
}

export function acceptRide(token, rideId) {
  return requestJson(API_URL, `/rides/${encodeURIComponent(rideId)}/accept`, {
    method: "POST",
    token
  });
}

export function updateRideStatus(token, rideId, status) {
  return requestJson(API_URL, `/rides/${encodeURIComponent(rideId)}/status`, {
    method: "PATCH",
    token,
    body: JSON.stringify({ status })
  });
}

export function getRideId(value) {
  const ride = value?.ride || value?.data?.ride || value?.data || value;
  return ride?.rideId || ride?._id || ride?.id || value?.rideId || null;
}

export function getRideStatus(value) {
  return value?.status || value?.ride?.status || value?.data?.status || value?.data?.ride?.status || "";
}
