import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import mongoose from "mongoose";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createClient } from "redis";
import { assertJwtConfiguration } from "../../../shared/auth/jwt.js";
import { RabbitMQClient } from "../../../shared/messaging/rabbitmq.js";
import { registerRideEventsConsumer } from "./consumers/ride-events.consumer.js";
import { createDriverRouter } from "./routes/drivers.js";
import { createDriverService } from "./services/driverService.js";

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

export function createApp({ redisClient, driverService }) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "10kb" }));
  app.use("/drivers", createDriverRouter({ redisClient, driverService }));

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      return next(error);
    }
    if (error?.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Request body must be valid JSON" });
    }

    console.error("Driver service request failed", error);
    return res.status(500).json({ error: "Internal server error" });
  });

  return app;
}

async function start() {
  assertJwtConfiguration();
  await mongoose.connect(getMongoUri());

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
  registerRideEventsConsumer(rabbit);
  await rabbit.start();

  const driverService = createDriverService();
  const app = createApp({ redisClient, driverService });
  const port = Number(process.env.DRIVER_SERVICE_PORT || 3003);
  const server = app.listen(port, () => {
    console.info(`Driver service listening on port ${port}`);
  });

  async function shutdown() {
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
      console.error("Driver service shutdown failed", error);
      process.exitCode = 1;
    });
  }

  process.once("SIGINT", handleShutdown);
  process.once("SIGTERM", handleShutdown);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  start().catch((error) => {
    console.error("Failed to start driver service", error);
    process.exitCode = 1;
  });
}