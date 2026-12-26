import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { registerRideEventsConsumer } from "../src/consumers/ride-events.consumer.js";
import { Driver } from "../src/models/Driver.js";

const originalUpdateOne = Driver.updateOne;
const originalFind = Driver.find;

afterEach(() => {
  Driver.updateOne = originalUpdateOne;
  Driver.find = originalFind;
});

test("ride dispatch includes the distance and cash fare details", async () => {
  let consumer;
  let publishedEvent;
  const rabbit = {
    addConsumer: (config) => {
      consumer = config;
    },
    publish: async (...args) => {
      publishedEvent = args;
    }
  };
  Driver.find = () => ({
    select: () => ({
      lean: async () => [{ phone: "+919876543210" }]
    })
  });

  registerRideEventsConsumer(rabbit);
  await consumer.handler({
    event: "ride.requested",
    rideId: "ride-123",
    riderId: "+919876543211",
    pickup: { address: "Pickup" },
    dropoff: { address: "Drop-off" },
    rideType: "auto",
    distanceKm: 6.7,
    estimatedFare: 26.8,
    paymentMethod: "cash"
  });

  assert.equal(publishedEvent[0], "ride.dispatch");
  assert.equal(publishedEvent[1].distanceKm, 6.7);
  assert.equal(publishedEvent[1].estimatedFare, 26.8);
  assert.equal(publishedEvent[1].paymentMethod, "cash");
});

test("ride completion enables Mongoose update pipelines when releasing the driver", async () => {
  let consumer;
  let updateArgs;
  const rabbit = {
    addConsumer: (config) => {
      consumer = config;
    }
  };
  Driver.updateOne = async (...args) => {
    updateArgs = args;
  };

  registerRideEventsConsumer(rabbit);
  await consumer.handler({
    event: "ride.completed",
    driverId: "+919876543210",
    rideId: "ride-123"
  });

  assert.deepEqual(updateArgs, [
    { phone: "+919876543210", activeRideId: "ride-123" },
    [{
      $set: {
        activeRideId: null,
        isAvailable: { $ifNull: ["$isOnline", false] }
      }
    }],
    { updatePipeline: true }
  ]);
});
