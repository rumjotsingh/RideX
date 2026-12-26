import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import mongoose from "mongoose";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createClient } from "redis";
import { assertJwtConfiguration } from "../../../shared/auth/jwt.js";
import { createAuthenticate } from "./middleware/authenticate.js";
import { createUserRouter } from "./routes/users.js";
import { createUserService } from "./services/userService.js";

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

export function createApp({ redisClient, userService }) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "10kb" }));
  app.use("/users", createUserRouter({ redisClient, userService }));

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      return next(error);
    }

    if (error?.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Request body must be valid JSON" });
    }

    console.error("User service request failed", error);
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

  const userService = createUserService();
  const app = createApp({ redisClient, userService });
  const port = Number(process.env.USER_SERVICE_PORT || 3001);
  const server = app.listen(port, () => {
    console.info(`User service listening on port ${port}`);
  });

  async function shutdown() {
    server.close(async () => {
      await redisClient.quit();
      await mongoose.disconnect();
      process.exit(0);
    });
  }

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  start().catch((error) => {
    console.error("Failed to start user service", error);
    process.exitCode = 1;
  });
}