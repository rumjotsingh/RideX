import dotenv from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createClient } from "redis";
import { RabbitMQClient } from "../../../shared/messaging/rabbitmq.js";
import { registerRideEventsConsumer } from "./consumers/ride-events.consumer.js";

dotenv.config({ path: resolve(dirname(fileURLToPath(import.meta.url)), "../../../.env") });

async function start() {
  const redisClient = createClient({
    url: process.env.REDIS_URL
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
  console.info("Notification service consuming ride events");

  async function shutdown() {
    try {
      await rabbit.close();
    } finally {
      await redisClient.quit();
    }
  }

  function handleShutdown() {
    shutdown().catch((error) => {
      console.error("Notification service shutdown failed", error);
      process.exitCode = 1;
    });
  }

  process.once("SIGINT", handleShutdown);
  process.once("SIGTERM", handleShutdown);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  start().catch((error) => {
    console.error("Failed to start notification service", error);
    process.exitCode = 1;
  });
}