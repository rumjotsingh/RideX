import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, before, test } from "node:test";
import { createApp } from "../src/server.js";

const TOKEN = "driver-test-token";
const PHONE = "+919876543210";
const SESSION_KEY = `auth:session:${createHash("sha256").update(TOKEN).digest("hex")}`;
let server;
let baseUrl;
const updates = [];

before(async () => {
  const driverService = {
    getProfile: async (phone) => ({ phone, isAvailable: false }),
    updateProfile: async (phone, changes) => {
      updates.push({ operation: "profile", phone, changes });
      return { phone, ...changes };
    },
    updateAvailability: async (phone, isAvailable) => {
      updates.push({ operation: "availability", phone, isAvailable });
      return { phone, isAvailable };
    },
    updateLocation: async (phone, location) => {
      updates.push({ operation: "location", phone, location });
      return { phone, location };
    }
  };
  const app = createApp({
    redisClient: {
      get: async (key) => key === SESSION_KEY ? JSON.stringify({ phone: PHONE }) : null
    },
    driverService
  });
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

async function request(path, { method = "GET", body, authenticated = true } = {}) {
  return fetch(`${baseUrl}/drivers${path}`, {
    method,
    headers: {
      ...(authenticated ? { Authorization: `Bearer ${TOKEN}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
}

test("driver routes require a valid session", async () => {
  const response = await request("/me", { authenticated: false });
  assert.equal(response.status, 401);
});

test("GET /drivers/me returns the authenticated driver's profile", async () => {
  const response = await request("/me");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { driver: { phone: PHONE, isAvailable: false } });
});

test("PATCH /drivers/me updates driver and vehicle fields", async () => {
  const response = await request("/me", {
    method: "PATCH",
    body: { firstName: "Aarav", vehicle: { type: "Auto", registrationNumber: "PB01AB1234" } }
  });
  assert.equal(response.status, 200);
  assert.deepEqual(updates.at(-1), {
    operation: "profile",
    phone: PHONE,
    changes: { firstName: "Aarav", vehicle: { type: "Auto", registrationNumber: "PB01AB1234" } }
  });
});

test("PATCH /drivers/availability validates and stores availability", async () => {
  const response = await request("/availability", {
    method: "PATCH",
    body: { isAvailable: true }
  });
  assert.equal(response.status, 200);
  assert.deepEqual(updates.at(-1), {
    operation: "availability",
    phone: PHONE,
    isAvailable: true
  });

  const invalidResponse = await request("/availability", {
    method: "PATCH",
    body: { isAvailable: "yes" }
  });
  assert.equal(invalidResponse.status, 400);
});

test("PATCH /drivers/location rejects coordinates outside geographic bounds", async () => {
  const response = await request("/location", {
    method: "PATCH",
    body: { latitude: 91, longitude: 10 }
  });
  assert.equal(response.status, 400);
});
