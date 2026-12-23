import "dotenv/config";
import cors from "cors";
import express from "express";
import { pathToFileURL } from "node:url";
import { createClient } from "redis";
import { createAuthRouter } from "./routes/auth.js";
import { createAuthService } from "./services/authService.js";

export function createApp({ authService }) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "10kb" }));
  app.use("/auth", createAuthRouter(authService));

  app.use((error, req, res, next) => {
    console.error("API gateway request failed", error);
    if (res.headersSent) {
      return next(error);
    }
    return res.status(500).json({ error: "Internal server error" });
  });

  return app;
}

async function start() {
  const redisClient = createClient({
    url: process.env.REDIS_URL || "redis://localhost:6379"
  });
  redisClient.on("error", (error) => {
    console.error("Redis client error", error.message);
  });

  await redisClient.connect();
  const authService = createAuthService(redisClient);
  const app = createApp({ authService });
  const port = Number(process.env.API_GATEWAY_PORT || 3000);
  const server = app.listen(port, () => {
    console.info(`API gateway listening on port ${port}`);
  });

  async function shutdown() {
    server.close(async () => {
      await redisClient.quit();
      process.exit(0);
    });
  }

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  start().catch((error) => {
    console.error("Failed to start API gateway", error);
    process.exitCode = 1;
  });
}