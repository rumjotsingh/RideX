import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import mongoose from "mongoose";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createClient } from "redis";
import { assertJwtConfiguration } from "../../../shared/auth/jwt.js";
import { RabbitMQClient } from "../../../shared/messaging/rabbitmq.js";
import { Ride } from "./models/Ride.js";
import { createRideRouter } from "./routes/rides.js";
import { createRideService } from "./services/rideService.js";

dotenv.config({ path: resolve(dirname(fileURLToPath(import.meta.url)), "../../../.env") });

export function getMongoUri() {
  if (process.env.MONGODB_URI) {
    return process.env.MONGODB_URI;
  }

  const username = encodeURIComponent(process.env.MONGO_ROOT_USERNAME || "uber");
  const password = encodeURIComponent(process.env.MONGO_ROOT_PASSWORD || "uber_local_password");
  const port = process.env.MONGO_PORT || "27017";
  return `mongodb://${username}:${password}@localhost:${port}/uber_clone?authSource=admin`;
}

export function createApp({ redisClient, rideService }) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "10kb" }));
  app.use("/rides", createRideRouter({ redisClient, rideService }));

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      return next(error);
    }

    if (error?.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Request body must be valid JSON" });
    }

    const statusCode = error.statusCode
      ?? (error.name === "ValidationError" || error.name === "CastError" ? 400 : null)
      ?? (error.code === 11000 ? 409 : 500);
    if (statusCode >= 500) {
      console.error("Ride service request failed", error);
    }
    return res.status(statusCode).json({
      error: statusCode >= 500 ? "Internal server error" : error.message
    });
  });

  return app;
}

async function start() {
  assertJwtConfiguration();
  await mongoose.connect(getMongoUri());
  await Ride.init();

  const redisClient = createClient({
    url: process.env.REDIS_URL || "redis://localhost:6379"
  });
  redisClient.on("error", (error) => {
    console.error("Redis client error", error.message);
  });
  await redisClient.connect();

  const rabbit = new RabbitMQClient({
    url: process.env.RABBITMQ_URL,
    redisClient
  });
  await rabbit.start();

  const rideService = createRideService(undefined, (routingKey, event) => rabbit.publish(routingKey, event));
  const app = createApp({ redisClient, rideService });
  const port = Number(process.env.RIDE_SERVICE_PORT || 3002);
  const server = app.listen(port, () => {
    console.info(`Ride service listening on port ${port}`);
  });
  const expiryTimer = setInterval(() => {
    rideService.expirePendingRides().catch((error) => {
      console.error("Ride expiration worker failed", error);
    });
  }, 10000);
  expiryTimer.unref();

  async function shutdown() {
    clearInterval(expiryTimer);
    try {
      await rabbit.close();
    } finally {
      try {
        await new Promise((resolve, reject) => {
          server.close((error) => error ? reject(error) : resolve());
        });
      } finally {
        try {
          await redisClient.quit();
        } finally {
          await mongoose.disconnect();
        }
      }
    }
  }

  function handleShutdown() {
    shutdown().catch((error) => {
      console.error("Ride service shutdown failed", error);
      process.exitCode = 1;
    });
  }

  process.once("SIGINT", handleShutdown);
  process.once("SIGTERM", handleShutdown);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  start().catch((error) => {
    console.error("Failed to start ride service", error);
    process.exitCode = 1;
  });
}
