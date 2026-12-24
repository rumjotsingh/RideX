const API_URL = import.meta.env.VITE_DRIVER_SERVICE_URL || "http://localhost:3003";

async function requestDriver(path, token, options = {}) {
  const response = await fetch(`${API_URL}/drivers${path}`, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  });

  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) {
    const error = new Error(data?.error || "Driver service request failed.");
    error.status = response.status;
    throw error;
  }
  return data;
}

export function getDriverProfile(token) {
  return requestDriver("/me", token);
}

export function updateDriverProfile(token, changes) {
  return requestDriver("/me", token, {
    method: "PATCH",
    body: JSON.stringify(changes)
  });
}

export function updateDriverAvailability(token, isAvailable) {
  return requestDriver("/availability", token, {
    method: "PATCH",
    body: JSON.stringify({ isAvailable })
  });
}

export function updateDriverLocation(token, location) {
  return requestDriver("/location", token, {
    method: "PATCH",
    body: JSON.stringify(location)
  });
}
