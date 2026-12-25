import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { registerRideEventsConsumer } from "../src/consumers/ride-events.consumer.js";
import { Driver } from "../src/models/Driver.js";

const originalUpdateOne = Driver.updateOne;

afterEach(() => {
  Driver.updateOne = originalUpdateOne;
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
