import { Server } from "socket.io";

const RIDE_ID_PATTERN = /^[a-f\d]{24}$/i;
const ACTIVE_RIDE_STATUSES = new Set(["accepted", "arrived", "in_progress"]);

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function roomForUser(userId) {
  return `user:${userId}`;
}

function roomForRide(rideId) {
  return `ride:${rideId}`;
}

function sendError(socket, error) {
  socket.emit("socket:error", { error });
}

function reply(callback, result) {
  if (typeof callback === "function") callback(result);
}

async function callService(baseUrl, path, token, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { "Content-Type": "application/json" } : {})
    }
  });
  const body = response.status === 204 ? null : await response.json();
  if (!response.ok) {
    throw new Error(body?.error || "The requested service is unavailable");
  }
  return body;
}

async function authenticateSocket(socket, authService) {
  const token = socket.data.token;
  const session = await authService.getSession(token);
  if (!session) {
    socket.disconnect(true);
    throw new Error("Authentication required");
  }
  return session;
}

async function getRideForSocket(socket, rideId) {
  if (typeof rideId !== "string" || !RIDE_ID_PATTERN.test(rideId)) {
    throw new Error("A valid rideId is required");
  }
  const { ride } = await callService(
    process.env.RIDE_SERVICE_URL || "http://localhost:3002",
    `/rides/${rideId}`,
    socket.data.token
  );
  return ride;
}

export function attachSocketServer(httpServer, { authService }) {
  const io = new Server(httpServer, {
    cors: {
      origin: true,
      methods: ["GET", "POST"]
    }
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      const session = await authService.getSession(token);
      if (!session) {
        return next(new Error("Authentication required"));
      }
      socket.data.token = token;
      socket.data.user = { id: session.data.phone, phone: session.data.phone };
      return next();
    } catch (error) {
      return next(error);
    }
  });

  io.on("connection", (socket) => {
    const { id: userId } = socket.data.user;
    socket.join(roomForUser(userId));
    const authTimer = setInterval(() => {
      authService.getSession(socket.data.token).then((session) => {
        if (!session) socket.disconnect(true);
      }).catch((error) => {
        console.error("Socket session validation failed", error.message);
        socket.disconnect(true);
      });
    }, 60000);
    authTimer.unref();

    socket.on("ride:join", async (payload, acknowledge) => {
      try {
        await authenticateSocket(socket, authService);
        if (!isObject(payload) || Object.keys(payload).some((key) => key !== "rideId")) {
          throw new Error("ride:join requires only rideId");
        }
        await getRideForSocket(socket, payload.rideId);
        await socket.join(roomForRide(payload.rideId));
        reply(acknowledge, { ok: true });
      } catch (error) {
        reply(acknowledge, { ok: false, error: error.message });
        sendError(socket, error.message);
      }
    });

    socket.on("ride:leave", async (payload, acknowledge) => {
      if (
        !isObject(payload) ||
        Object.keys(payload).some((key) => key !== "rideId") ||
        typeof payload.rideId !== "string" ||
        !RIDE_ID_PATTERN.test(payload.rideId)
      ) {
        reply(acknowledge, { ok: false, error: "ride:leave requires a valid rideId" });
        return;
      }
      await socket.leave(roomForRide(payload.rideId));
      reply(acknowledge, { ok: true });
    });

    socket.on("driver:availability:update", async (payload, acknowledge) => {
      try {
        await authenticateSocket(socket, authService);
        if (!isObject(payload) || Object.keys(payload).length !== 1 || typeof payload.isAvailable !== "boolean") {
          throw new Error("isAvailable must be a boolean");
        }
        const { driver } = await callService(
          process.env.DRIVER_SERVICE_URL || "http://localhost:3003",
          "/drivers/me",
          socket.data.token
        );
        if (driver.isAvailable !== payload.isAvailable) {
          throw new Error("Update driver availability through the driver API before joining realtime dispatch");
        }
        if (driver.isAvailable) socket.join("drivers:online");
        else socket.leave("drivers:online");
        reply(acknowledge, { ok: true });
      } catch (error) {
        reply(acknowledge, { ok: false, error: error.message });
        sendError(socket, error.message);
      }
    });

    socket.on("driver:location:update", async (payload, acknowledge) => {
      try {
        await authenticateSocket(socket, authService);
        if (
          !isObject(payload) ||
          Object.keys(payload).some((key) => !["rideId", "latitude", "longitude"].includes(key)) ||
          Object.keys(payload).length !== 3 ||
          typeof payload.latitude !== "number" ||
          !Number.isFinite(payload.latitude) ||
          payload.latitude < -90 ||
          payload.latitude > 90 ||
          typeof payload.longitude !== "number" ||
          !Number.isFinite(payload.longitude) ||
          payload.longitude < -180 ||
          payload.longitude > 180
        ) {
          throw new Error("A rideId and valid latitude and longitude are required");
        }
        const ride = await getRideForSocket(socket, payload.rideId);
        if (ride.driverPhone !== socket.data.user.phone || !ACTIVE_RIDE_STATUSES.has(ride.status)) {
          throw new Error("Only the assigned driver can update this ride's location");
        }
        await socket.join(roomForRide(payload.rideId));
        await callService(
          process.env.DRIVER_SERVICE_URL || "http://localhost:3003",
          "/drivers/location",
          socket.data.token,
          {
            method: "PATCH",
            body: JSON.stringify({ latitude: payload.latitude, longitude: payload.longitude })
          }
        );
        const location = {
          rideId: payload.rideId,
          driverId: socket.data.user.id,
          latitude: payload.latitude,
          longitude: payload.longitude,
          timestamp: new Date().toISOString()
        };
        io.to(roomForRide(payload.rideId)).emit("driver:location", location);
        reply(acknowledge, { ok: true });
      } catch (error) {
        reply(acknowledge, { ok: false, error: error.message });
        sendError(socket, error.message);
      }
    });

    socket.on("rider:location:update", async (payload, acknowledge) => {
      try {
        await authenticateSocket(socket, authService);
        if (
          !isObject(payload) ||
          Object.keys(payload).some((key) => !["rideId", "latitude", "longitude"].includes(key)) ||
          Object.keys(payload).length !== 3 ||
          typeof payload.latitude !== "number" ||
          !Number.isFinite(payload.latitude) ||
          payload.latitude < -90 ||
          payload.latitude > 90 ||
          typeof payload.longitude !== "number" ||
          !Number.isFinite(payload.longitude) ||
          payload.longitude < -180 ||
          payload.longitude > 180
        ) {
          throw new Error("A rideId and valid latitude and longitude are required");
        }
        const ride = await getRideForSocket(socket, payload.rideId);
        if (ride.riderPhone !== socket.data.user.phone || !ACTIVE_RIDE_STATUSES.has(ride.status)) {
          throw new Error("Only the rider can update this ride's location");
        }
        io.to(roomForRide(payload.rideId)).emit("rider:location", {
          rideId: payload.rideId,
          riderId: socket.data.user.id,
          latitude: payload.latitude,
          longitude: payload.longitude,
          timestamp: new Date().toISOString()
        });
        reply(acknowledge, { ok: true });
      } catch (error) {
        reply(acknowledge, { ok: false, error: error.message });
        sendError(socket, error.message);
      }
    });

    socket.on("disconnect", () => {
      clearInterval(authTimer);
      socket.leave("drivers:online");
    });
  });

  return io;
}

export function publishRideEventToSockets(io, event) {
  const rideId = event.rideId;
  const recipientRooms = [event.riderId, event.driverId]
    .filter((userId) => typeof userId === "string")
    .map(roomForUser);

  if (event.event === "ride.dispatch") {
    const offer = {
      eventId: event.eventId,
      rideId,
      pickup: event.pickup,
      dropoff: event.dropoff,
      rideType: event.rideType,
      estimatedFare: event.estimatedFare
    };
    for (const phone of event.eligibleDriverPhones || []) {
      io.to(roomForUser(phone)).emit("ride:new", offer);
    }
    return;
  }

  const update = {
    eventId: event.eventId,
    rideId,
    status: event.status,
    timestamp: event.timestamp
  };
  if (event.event === "ride.accepted") {
    for (const room of recipientRooms) {
      io.in(room).socketsJoin(roomForRide(rideId));
    }
    if (typeof event.driverId === "string") {
      io.in(roomForUser(event.driverId)).socketsLeave("drivers:online");
    }
    for (const room of recipientRooms) {
      io.to(room).emit("ride:accepted", update);
    }
    io.to("drivers:online").emit("ride:status", update);
  } else if (event.event === "ride.cancelled") {
    for (const room of recipientRooms) {
      io.to(room).emit("ride:cancelled", update);
    }
    io.to("drivers:online").emit("ride:status", update);
  } else if (event.event === "ride.expired") {
    for (const room of recipientRooms) {
      io.to(room).emit("ride:expired", update);
    }
    io.to("drivers:online").emit("ride:status", update);
  } else if (event.event.startsWith("ride.")) {
    for (const room of recipientRooms) {
      io.to(room).emit("ride:status", update);
    }
  }
}
