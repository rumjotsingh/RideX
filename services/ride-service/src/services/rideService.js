import { Ride } from "../models/Ride.js";
import { createEvent } from "../../../../shared/messaging/rabbitmq.js";

export class RideServiceError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.name = "RideServiceError";
    this.statusCode = statusCode;
  }
}

const NOT_FOUND = "Ride not found";
const NOT_PARTICIPANT = "You are not a participant in this ride";
const DRIVER_ONLY = "Only the assigned driver can update ride status";
const INVALID_TRANSITION = "Ride status cannot be changed from its current state";

function requireRide(ride) {
  if (!ride) {
    throw new RideServiceError(NOT_FOUND, 404);
  }
  return ride;
}

function requireParticipant(ride, phone) {
  if (ride.riderPhone !== phone && ride.driverPhone !== phone) {
    throw new RideServiceError(NOT_PARTICIPANT, 403);
  }
}

export function createRideService(
  rideModel = Ride,
  publishEvent = async () => {},
  requestTtlMs = Number(process.env.RIDE_REQUEST_TTL_MS || 120000)
) {
  function rideEvent(eventName, ride) {
    return createEvent(eventName, {
      rideId: String(ride._id),
      riderId: ride.riderPhone,
      driverId: ride.driverPhone,
      status: ride.status,
      pickup: ride.pickup,
      dropoff: ride.dropoff,
      rideType: ride.rideType,
      distanceKm: ride.distanceKm,
      estimatedFare: ride.estimatedFare,
      paymentMethod: ride.paymentMethod
    });
  }

  async function emitRideEvent(eventName, ride) {
    await publishEvent(eventName, rideEvent(eventName, ride));
  }

  async function createRide(riderPhone, details) {
    const expiresAt = new Date(Date.now() + requestTtlMs);
    const ride = await rideModel.create({ ...details, riderPhone, expiresAt });
    await emitRideEvent("ride.requested", ride);
    return ride;
  }

  async function getRide(phone, rideId) {
    const ride = requireRide(await rideModel.findById(rideId));
    requireParticipant(ride, phone);
    return ride;
  }

  async function getRideHistory(phone) {
    return rideModel
      .find({ $or: [{ riderPhone: phone }, { driverPhone: phone }] })
      .sort({ createdAt: -1 });
  }

  async function acceptRide(driverPhone, rideId) {
    const ride = requireRide(await rideModel.findById(rideId));
    if (ride.riderPhone === driverPhone) {
      throw new RideServiceError("A rider cannot accept their own ride", 403);
    }
    const now = new Date();
    if (ride.status !== "requested" || ride.driverPhone || ride.expiresAt <= now) {
      throw new RideServiceError(INVALID_TRANSITION, 409);
    }

    const acceptedRide = await rideModel.findOneAndUpdate(
      {
        _id: ride._id,
        status: "requested",
        driverPhone: null,
        expiresAt: { $gt: now }
      },
      { $set: { driverPhone, status: "accepted", acceptedAt: new Date() } },
      { returnDocument: "after", runValidators: true }
    );
    if (!acceptedRide) {
      throw new RideServiceError(INVALID_TRANSITION, 409);
    }
    await emitRideEvent("ride.accepted", acceptedRide);
    return acceptedRide;
  }

  async function updateRideStatus(driverPhone, rideId, status) {
    const ride = requireRide(await rideModel.findById(rideId));
    requireParticipant(ride, driverPhone);
    if (ride.driverPhone !== driverPhone) {
      throw new RideServiceError(DRIVER_ONLY, 403);
    }

    const timestampByStatus = {
      arrived: "arrivedAt",
      in_progress: "startedAt",
      completed: "completedAt"
    };
    const allowedStatus = {
      accepted: "arrived",
      arrived: "in_progress",
      in_progress: "completed"
    }[ride.status];
    if (status !== allowedStatus) {
      throw new RideServiceError(INVALID_TRANSITION, 409);
    }

    const updatedRide = await rideModel.findOneAndUpdate(
      { _id: ride._id, driverPhone, status: ride.status },
      { $set: { status, [timestampByStatus[status]]: new Date() } },
      { returnDocument: "after", runValidators: true }
    );
    if (!updatedRide) {
      throw new RideServiceError(INVALID_TRANSITION, 409);
    }
    const eventByStatus = {
      arrived: "ride.arrived",
      in_progress: "ride.started",
      completed: "ride.completed"
    };
    await emitRideEvent(eventByStatus[status], updatedRide);
    return updatedRide;
  }

  async function cancelRide(phone, rideId) {
    const ride = requireRide(await rideModel.findById(rideId));
    requireParticipant(ride, phone);
    if (!["requested", "accepted", "arrived"].includes(ride.status)) {
      throw new RideServiceError(INVALID_TRANSITION, 409);
    }

    const cancelledRide = await rideModel.findOneAndUpdate(
      {
        _id: ride._id,
        status: ride.status,
        $or: [{ riderPhone: phone }, { driverPhone: phone }]
      },
      { $set: { status: "cancelled", cancelledAt: new Date() } },
      { returnDocument: "after", runValidators: true }
    );
    if (!cancelledRide) {
      throw new RideServiceError(INVALID_TRANSITION, 409);
    }
    await emitRideEvent("ride.cancelled", cancelledRide);
    return cancelledRide;
  }

  async function expirePendingRides() {
    const now = new Date();
    const expiredRides = await rideModel.find({
      status: "requested",
      expiresAt: { $lte: now }
    }).select("_id");

    for (const candidate of expiredRides) {
      const expiredRide = await rideModel.findOneAndUpdate(
        { _id: candidate._id, status: "requested", expiresAt: { $lte: now } },
        { $set: { status: "expired", expiredAt: now } },
        { returnDocument: "after", runValidators: true }
      );
      if (expiredRide) {
        await emitRideEvent("ride.expired", expiredRide);
      }
    }
  }

  return {
    createRide,
    getRide,
    getRideHistory,
    acceptRide,
    updateRideStatus,
    cancelRide,
    expirePendingRides
  };
}
