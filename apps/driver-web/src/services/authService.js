const API_URL = import.meta.env.VITE_API_GATEWAY_URL || "http://localhost:3000";

async function requestAuth(path, options = {}) {
  const response = await fetch(`${API_URL}/auth${path}`, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers
    }
  });

  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) {
    throw new Error(data?.error || "Authentication request failed.");
  }
  return data;
}

export function sendOtp(phone) {
  return requestAuth("/send-otp", {
    method: "POST",
    body: JSON.stringify({ phone })
  });
}

export function verifyOtp(phone, otp) {
  return requestAuth("/verify-otp", {
    method: "POST",
    body: JSON.stringify({ phone, otp })
  });
}
