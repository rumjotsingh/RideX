import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import { createServer } from "node:http";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createClient } from "redis";
import { assertJwtConfiguration } from "../../../shared/auth/jwt.js";
import { RabbitMQClient } from "../../../shared/messaging/rabbitmq.js";
import { registerRideEventsConsumer } from "./consumers/ride-events.consumer.js";
import { createRideProxyRouter } from "./routes/rides.js";
import { createAuthRouter } from "./routes/auth.js";
import { attachSocketServer } from "./sockets/socketServer.js";
import { createAuthService } from "./services/authService.js";

dotenv.config({ path: resolve(dirname(fileURLToPath(import.meta.url)), "../../../.env") });

export function createApp({ authService, onLogout }) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "10kb" }));
  app.use("/auth", createAuthRouter(authService, onLogout));
  app.use("/rides", createRideProxyRouter(authService));

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      return next(error);
    }
    const statusCode = error.statusCode || 500;
    if (statusCode >= 500) console.error("API gateway request failed", error);
    return res.status(statusCode).json({
      error: statusCode >= 500 ? "Internal server error" : error.message
    });
  });

  return app;
}

async function start() {
  assertJwtConfiguration();
  const redisClient = createClient({
    url: process.env.REDIS_URL || "redis://localhost:6379"
  });
  redisClient.on("error", (error) => {
    console.error("Redis client error", error.message);
  });

  await redisClient.connect();
  const authService = createAuthService(redisClient);
  let io;
  const app = createApp({
    authService,
    onLogout: (userId) => io?.in(`user:${userId}`).disconnectSockets(true)
  });
  const httpServer = createServer(app);
  io = attachSocketServer(httpServer, { authService });
  const rabbit = new RabbitMQClient({
    url: process.env.RABBITMQ_URL,
    redisClient
  });
  registerRideEventsConsumer(rabbit, io);
  await rabbit.start();

  const port = Number(process.env.API_GATEWAY_PORT || 3000);
  httpServer.listen(port, () => {
    console.info(`API gateway listening on port ${port}`);
  });

  async function shutdown() {
    try {
      await rabbit.close();
    } catch (error) {
      console.error("API gateway RabbitMQ shutdown failed", error);
    } finally {
      try {
        await new Promise((resolve) => io.close(resolve));
      } catch (error) {
        console.error("API gateway Socket.IO shutdown failed", error);
        process.exitCode = 1;
      } finally {
        try {
          await redisClient.quit();
        } catch (error) {
          console.error("API gateway Redis shutdown failed", error);
          process.exitCode = 1;
        }
      }
    }
  }

  process.once("SIGINT", () => shutdown());
  process.once("SIGTERM", () => shutdown());
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  start().catch((error) => {
    console.error("Failed to start API gateway", error);
    process.exitCode = 1;
  });
}