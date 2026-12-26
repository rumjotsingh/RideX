import mongoose from "mongoose";

const PHONE_PATTERN = /^\+[1-9]\d{7,14}$/;
const RIDE_TYPES = ["bike", "auto", "mini", "xl"];
const RIDE_STATUSES = ["requested", "accepted", "arrived", "in_progress", "completed", "cancelled", "expired"];

const placeSchema = new mongoose.Schema(
  {
    address: { type: String, required: true, trim: true, maxlength: 300 },
    latitude: { type: Number, min: -90, max: 90, default: null },
    longitude: { type: Number, min: -180, max: 180, default: null }
  },
  { _id: false }
);

const rideSchema = new mongoose.Schema(
  {
    riderPhone: {
      type: String,
      required: true,
      trim: true,
      match: PHONE_PATTERN
    },
    driverPhone: {
      type: String,
      default: null,
      trim: true,
      match: PHONE_PATTERN
    },
    pickup: { type: placeSchema, required: true },
    dropoff: { type: placeSchema, required: true },
    rideType: { type: String, required: true, enum: RIDE_TYPES },
    distanceKm: { type: Number, required: true, min: 0 },
    estimatedFare: { type: Number, default: null, min: 0 },
    paymentMethod: { type: String, default: "cash", enum: ["cash"] },
    status: { type: String, required: true, enum: RIDE_STATUSES, default: "requested" },
    acceptedAt: { type: Date, default: null },
    arrivedAt: { type: Date, default: null },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    expiredAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null }
  },
  { timestamps: true }
);

rideSchema.index({ riderPhone: 1, createdAt: -1 });
rideSchema.index({ driverPhone: 1, createdAt: -1 });
rideSchema.index(
  { driverPhone: 1 },
  {
    name: "one_active_ride_per_driver",
    unique: true,
    partialFilterExpression: {
      driverPhone: { $type: "string" },
      status: { $in: ["accepted", "arrived", "in_progress"] }
    }
  }
);
rideSchema.index({ status: 1, expiresAt: 1 });

export const Ride = mongoose.models.Ride || mongoose.model("Ride", rideSchema);
