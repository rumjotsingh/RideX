import amqp from "amqplib";
import { randomUUID } from "node:crypto";

const EXCHANGE = "ride_events";
const DEAD_EXCHANGE = "ride_events.dead";
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 5000;
const DEDUPLICATION_TTL_SECONDS = 7 * 24 * 60 * 60;
const EVENT_NAMES = new Set([
  "ride.requested",
  "ride.accepted",
  "ride.arrived",
  "ride.started",
  "ride.completed",
  "ride.cancelled",
  "ride.expired",
  "ride.dispatch"
]);

function retryQueueName(queue, routingKey) {
  return `${queue}.retry.${routingKey.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
}

export class RabbitMQClient {
  constructor({ url, redisClient, logger = console }) {
    if (typeof url !== "string" || !url) {
      throw new Error("RABBITMQ_URL must be configured");
    }
    this.url = url;
    this.redisClient = redisClient;
    this.logger = logger;
    this.consumers = [];
    this.channels = [];
    this.connection = null;
    this.publisher = null;
    this.reconnectTimer = null;
    this.reconnectDelay = 1000;
    this.stopped = true;
    this.connecting = null;
  }

  addConsumer({ queue, bindings, handler }) {
    this.consumers.push({ queue, bindings, handler });
  }

  async start() {
    this.stopped = false;
    try {
      await this.connect();
    } catch (error) {
      this.logger.error("Initial RabbitMQ connection failed; retrying", error.message);
      this.scheduleReconnect();
    }
  }

  async connect() {
    if (this.connecting) return this.connecting;
    this.connecting = (async () => {
      let connection;
      try {
        connection = await amqp.connect(this.url);
        this.connection = connection;
        connection.on("error", (error) => this.logger.error("RabbitMQ connection error", error.message));
        connection.once("close", () => {
          if (this.connection === connection) {
            this.connection = null;
            this.publisher = null;
            this.channels = [];
            this.scheduleReconnect();
          }
        });

        const publisher = await connection.createConfirmChannel();
        await publisher.assertExchange(EXCHANGE, "topic", { durable: true });
        await publisher.assertExchange(DEAD_EXCHANGE, "direct", { durable: true });
        publisher.on("error", (error) => this.logger.error("RabbitMQ publisher error", error.message));
        publisher.once("close", () => {
          if (this.connection === connection && !this.stopped) {
            connection.close().catch((error) => this.logger.error("RabbitMQ reconnect trigger failed", error.message));
          }
        });
        this.publisher = publisher;

        for (const consumer of this.consumers) {
          await this.startConsumer(connection, consumer);
        }
        this.reconnectDelay = 1000;
      } catch (error) {
        if (connection) {
          await connection.close().catch((closeError) => {
            this.logger.error("RabbitMQ connection cleanup failed", closeError.message);
          });
        }
        throw error;
      }
    })();

    try {
      await this.connecting;
    } finally {
      this.connecting = null;
    }
  }

  async startConsumer(connection, { queue, bindings, handler }) {
    const channel = await connection.createConfirmChannel();
    this.channels.push(channel);
    channel.on("error", (error) => this.logger.error(`RabbitMQ consumer error (${queue})`, error.message));
    channel.once("close", () => {
      if (this.connection === connection && !this.stopped) {
        connection.close().catch((error) => this.logger.error("RabbitMQ reconnect trigger failed", error.message));
      }
    });
    await channel.assertQueue(queue, {
      durable: true,
      arguments: {
        "x-dead-letter-exchange": DEAD_EXCHANGE,
        "x-dead-letter-routing-key": `${queue}.dead`
      }
    });
    await channel.assertQueue(`${queue}.dead`, { durable: true });
    await channel.bindQueue(`${queue}.dead`, DEAD_EXCHANGE, `${queue}.dead`);

    for (const routingKey of bindings) {
      await channel.bindQueue(queue, EXCHANGE, routingKey);
      await channel.assertQueue(retryQueueName(queue, routingKey), {
        durable: true,
        arguments: {
          "x-message-ttl": RETRY_DELAY_MS,
          "x-dead-letter-exchange": EXCHANGE,
          "x-dead-letter-routing-key": routingKey
        }
      });
    }

    await channel.prefetch(1);
    await channel.consume(queue, (message) => {
      if (message) {
        this.handleMessage(channel, queue, handler, message).catch((error) => {
          this.logger.error(`RabbitMQ message handler failed (${queue})`, error);
          channel.nack(message, false, false);
        });
      }
    }, { noAck: false });
  }

  async handleMessage(channel, queue, handler, message) {
    const routingKey = message.fields.routingKey;
    try {
      const event = JSON.parse(message.content.toString("utf8"));
      if (
        typeof event.eventId !== "string" ||
        !event.eventId ||
        event.event !== routingKey ||
        !EVENT_NAMES.has(event.event) ||
        typeof event.rideId !== "string"
      ) {
        throw new Error("RabbitMQ event envelope is invalid");
      }

      const deduplicationKey = `rabbit:processed:${queue}:${event.eventId}`;
      if (await this.redisClient.get(deduplicationKey)) {
        channel.ack(message);
        return;
      }

      await handler(event, routingKey);
      await this.redisClient.set(deduplicationKey, "1", { EX: DEDUPLICATION_TTL_SECONDS });
      channel.ack(message);
    } catch (error) {
      const retries = Number(message.properties.headers?.["x-retry-count"] || 0);
      this.logger.error(`RabbitMQ processing failed (${queue}, ${routingKey})`, error);
      if (retries < MAX_RETRIES) {
        const retryQueue = retryQueueName(queue, routingKey);
        const headers = { ...message.properties.headers, "x-retry-count": retries + 1 };
        await new Promise((resolve, reject) => {
          channel.sendToQueue(retryQueue, message.content, {
            persistent: true,
            contentType: "application/json",
            headers
          }, (publishError) => publishError ? reject(publishError) : resolve());
        });
        channel.ack(message);
      } else {
        channel.nack(message, false, false);
      }
    }
  }

  async publish(routingKey, event) {
    if (!this.publisher) {
      throw new Error("RabbitMQ publisher is not connected");
    }
    const body = Buffer.from(JSON.stringify(event));
    await new Promise((resolve, reject) => {
      this.publisher.publish(EXCHANGE, routingKey, body, {
        persistent: true,
        contentType: "application/json",
        messageId: event.eventId,
        timestamp: Date.now()
      }, (error) => error ? reject(error) : resolve());
    });
  }

  scheduleReconnect() {
    if (this.stopped || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect().catch((error) => {
        this.logger.error("RabbitMQ reconnect failed", error.message);
        this.reconnectDelay = Math.min(this.reconnectDelay * 2, 30000);
        this.scheduleReconnect();
      });
    }, this.reconnectDelay);
    this.reconnectTimer.unref();
  }

  async close() {
    this.stopped = true;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    const connection = this.connection;
    this.connection = null;
    this.publisher = null;
    this.channels = [];
    if (connection) {
      await connection.close();
    }
  }
}

export function createEvent(event, details) {
  return {
    eventId: randomUUID(),
    event,
    timestamp: new Date().toISOString(),
    ...details
  };
}
