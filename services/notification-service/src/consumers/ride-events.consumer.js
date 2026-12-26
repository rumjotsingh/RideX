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
    queue: "notification.ride-events",
    bindings: RIDE_EVENT_BINDINGS,
    handler: async (event) => {
      const recipients = [
        event.riderId ? "rider" : null,
        event.driverId ? "driver" : null
      ].filter(Boolean);

      console.info("Ride notification processed", {
        eventId: event.eventId,
        event: event.event,
        rideId: event.rideId,
        recipients
      });
    }
  });
}
