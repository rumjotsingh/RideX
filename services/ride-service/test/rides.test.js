import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, before, test } from "node:test";
import { createAccessToken } from "../../../shared/auth/jwt.js";
import { createApp } from "../src/server.js";
import { createRideService } from "../src/services/rideService.js";

const JWT_SECRET = "ride-service-test-secret-with-32-characters";
const RIDER_PHONE = "+919876543210";
const DRIVER_PHONE = "+919876543211";
const OTHER_PHONE = "+919876543212";
const RIDER_TOKEN = createAccessToken(RIDER_PHONE, JWT_SECRET);
const DRIVER_TOKEN = createAccessToken(DRIVER_PHONE, JWT_SECRET);
const OTHER_TOKEN = createAccessToken(OTHER_PHONE, JWT_SECRET);
const sessions = new Map([
  [RIDER_TOKEN, RIDER_PHONE],
  [DRIVER_TOKEN, DRIVER_PHONE],
  [OTHER_TOKEN, OTHER_PHONE]
]);
const records = new Map();
let nextId = 1;
let server;
let baseUrl;

function matches(record, query) {
  for (const [field, expected] of Object.entries(query)) {
    if (field === "$or") {
      if (!expected.some((clause) => matches(record, clause))) return false;
    } else if (expected && typeof expected === "object" && "$in" in expected) {
      if (!expected.$in.includes(record[field])) return false;
    } else if (expected && typeof expected === "object" && "$gt" in expected) {
      if (!(record[field] > expected.$gt)) return false;
    } else if (expected && typeof expected === "object" && "$lte" in expected) {
      if (!(record[field] <= expected.$lte)) return false;
    } else if (record[field] !== expected) {
      return false;
    }
  }
  return true;
}

const rideModel = {
  async create(details) {
    const now = new Date();
    const ride = {
      _id: String(nextId++).padStart(24, "0"),
      driverPhone: null,
      status: "requested",
      acceptedAt: null,
      startedAt: null,
      completedAt: null,
      cancelledAt: null,
      createdAt: now,
      updatedAt: now,
      ...details
    };
    records.set(ride._id, ride);
    return ride;
  },

  async findById(id) {
    return records.get(String(id)) ?? null;
  },

  find(query) {
    return {
      sort: async () => [...records.values()]
        .filter((record) => matches(record, query))
        .sort((left, right) => right.createdAt - left.createdAt)
    };
  },

  async findOneAndUpdate(query, update) {
    const ride = [...records.values()].find((record) => matches(record, query));
    if (!ride) return null;

    const updatedRide = { ...ride, ...update.$set, updatedAt: new Date() };
    records.set(ride._id, updatedRide);
    return updatedRide;
  }
};

function tokenKey(token) {
  return `auth:session:${createHash("sha256").update(token).digest("hex")}`;
}

function makeSessionValues() {
  return new Map(
    [...sessions].map(([token, phone]) => [tokenKey(token), JSON.stringify({ phone })])
  );
}

before(async () => {
  process.env.JWT_SECRET = JWT_SECRET;
  const sessionValues = makeSessionValues();
  const app = createApp({
    redisClient: { get: async (key) => sessionValues.get(key) ?? null },
    rideService: createRideService(rideModel)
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

async function request(path, { method = "GET", token = RIDER_TOKEN, body } = {}) {
  return fetch(`${baseUrl}/rides${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
}

async function createRide(token = RIDER_TOKEN) {
  return request("/", {
    method: "POST",
    token,
    body: {
      pickup: { address: "Central Station", latitude: 30.7333, longitude: 76.7794 },
      dropoff: { address: "City Mall" },
      rideType: "auto",
      distanceKm: 6.7
    }
  });
}

test("ride routes require a valid session and validate requested rides", async () => {
  const unauthenticated = await request("/", { method: "POST", token: null, body: {} });
  assert.equal(unauthenticated.status, 401);

  const invalid = await request("/", {
    method: "POST",
    body: {
      pickup: { address: "Central Station", latitude: 30 },
      dropoff: { address: "City Mall" },
      rideType: "spaceship"
    }
  });
  assert.equal(invalid.status, 400);

  const clientControlledFare = await request("/", {
    method: "POST",
    body: {
      pickup: { address: "Central Station" },
      dropoff: { address: "City Mall" },
      rideType: "auto",
      distanceKm: 6.7,
      estimatedFare: 1,
      paymentMethod: "upi"
    }
  });
  assert.equal(clientControlledFare.status, 400);
});

test("riders can create, retrieve, and view only their ride history", async () => {
  const created = await createRide();
  assert.equal(created.status, 201);
  const { ride } = await created.json();
  assert.equal(ride.riderPhone, RIDER_PHONE);
  assert.equal(ride.status, "requested");
  assert.equal(ride.distanceKm, 6.7);
  assert.equal(ride.estimatedFare, 26.8);
  assert.equal(ride.paymentMethod, "cash");

  const retrieved = await request(`/${ride._id}`);
  assert.equal(retrieved.status, 200);
  assert.equal((await retrieved.json()).ride._id, ride._id);

  const denied = await request(`/${ride._id}`, { token: OTHER_TOKEN });
  assert.equal(denied.status, 403);

  const history = await request("/history");
  assert.deepEqual((await history.json()).rides.map(({ _id }) => _id), [ride._id]);
  const otherHistory = await request("/history", { token: OTHER_TOKEN });
  assert.deepEqual((await otherHistory.json()).rides, []);
});

test("only the assigned driver can advance the ride through its status lifecycle", async () => {
  const created = await createRide();
  const rideId = (await created.json()).ride._id;

  const accepted = await request(`/${rideId}/accept`, { method: "POST", token: DRIVER_TOKEN });
  assert.equal(accepted.status, 200);
  assert.equal((await accepted.json()).ride.status, "accepted");

  const duplicateAccept = await request(`/${rideId}/accept`, { method: "POST", token: OTHER_TOKEN });
  assert.equal(duplicateAccept.status, 409);

  const riderUpdate = await request(`/${rideId}/status`, {
    method: "PATCH",
    body: { status: "in_progress" }
  });
  assert.equal(riderUpdate.status, 403);

  const arrived = await request(`/${rideId}/status`, {
    method: "PATCH",
    token: DRIVER_TOKEN,
    body: { status: "arrived" }
  });
  assert.equal(arrived.status, 200);

  const started = await request(`/${rideId}/status`, {
    method: "PATCH",
    token: DRIVER_TOKEN,
    body: { status: "in_progress" }
  });
  assert.equal(started.status, 200);
  assert.ok((await started.json()).ride.startedAt);

  const completed = await request(`/${rideId}/status`, {
    method: "PATCH",
    token: DRIVER_TOKEN,
    body: { status: "completed" }
  });
  assert.equal(completed.status, 200);
  assert.equal((await completed.json()).ride.status, "completed");
});

test("participants can cancel before a trip starts but not during a trip", async () => {
  const created = await createRide();
  const rideId = (await created.json()).ride._id;
  const accepted = await request(`/${rideId}/accept`, { method: "POST", token: DRIVER_TOKEN });
  assert.equal(accepted.status, 200);

  const cancelled = await request(`/${rideId}/cancel`, { method: "POST" });
  assert.equal(cancelled.status, 200);
  assert.equal((await cancelled.json()).ride.status, "cancelled");

  const anotherRide = await createRide();
  const anotherRideId = (await anotherRide.json()).ride._id;
  await request(`/${anotherRideId}/accept`, { method: "POST", token: DRIVER_TOKEN });
  await request(`/${anotherRideId}/status`, {
    method: "PATCH",
    token: DRIVER_TOKEN,
    body: { status: "arrived" }
  });
  await request(`/${anotherRideId}/status`, {
    method: "PATCH",
    token: DRIVER_TOKEN,
    body: { status: "in_progress" }
  });
  const tooLate = await request(`/${anotherRideId}/cancel`, { method: "POST" });
  assert.equal(tooLate.status, 409);
});
