import { Driver } from "../models/Driver.js";
import { createEvent } from "../../../../shared/messaging/rabbitmq.js";

const RIDE_EVENT_BINDINGS = [
  "ride.requested",
  "ride.accepted",
  "ride.arrived",
  "ride.started",
  "ride.completed",
  "ride.cancelled",
  "ride.expired"
];

export function registerRideEventsConsumer(rabbit) {
  rabbit.addConsumer({
    queue: "driver.ride-events",
    bindings: RIDE_EVENT_BINDINGS,
    handler: async (event) => {
      if (event.event === "ride.requested") {
        const drivers = await Driver.find({ isOnline: true, isAvailable: true })
          .select("phone")
          .lean();
        await rabbit.publish("ride.dispatch", createEvent("ride.dispatch", {
          rideId: event.rideId,
          riderId: event.riderId,
          pickup: event.pickup,
          dropoff: event.dropoff,
          rideType: event.rideType,
          distanceKm: event.distanceKm,
          estimatedFare: event.estimatedFare,
          paymentMethod: event.paymentMethod,
          eligibleDriverPhones: drivers.map(({ phone }) => phone)
        }));
        return;
      }

      if (event.event === "ride.accepted" && event.driverId) {
        await Driver.updateOne(
          { phone: event.driverId, activeRideId: null },
          { $set: { activeRideId: event.rideId, isAvailable: false } }
        );
        return;
      }

      if (
        ["ride.completed", "ride.cancelled", "ride.expired"].includes(event.event) &&
        event.driverId
      ) {
        await Driver.updateOne(
          { phone: event.driverId, activeRideId: event.rideId },
          [{
            $set: {
              activeRideId: null,
              isAvailable: { $ifNull: ["$isOnline", false] }
            }
          }],
          { updatePipeline: true }
        );
      }
    }
  });
}
