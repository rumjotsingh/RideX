import { publishRideEventToSockets } from "../sockets/socketServer.js";

const RIDE_EVENT_BINDINGS = [
  "ride.requested",
  "ride.accepted",
  "ride.arrived",
  "ride.started",
  "ride.completed",
  "ride.cancelled",
  "ride.expired",
  "ride.dispatch"
];

export function registerRideEventsConsumer(rabbit, io) {
  rabbit.addConsumer({
    queue: "gateway.ride-events",
    bindings: RIDE_EVENT_BINDINGS,
    handler: async (event) => publishRideEventToSockets(io, event)
  });
}
