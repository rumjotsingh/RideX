import mongoose from "mongoose";

const PHONE_PATTERN = /^\+[1-9]\d{7,14}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const driverSchema = new mongoose.Schema(
  {
    phone: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      trim: true,
      match: PHONE_PATTERN
    },
    firstName: { type: String, default: null, trim: true, maxlength: 50 },
    lastName: { type: String, default: null, trim: true, maxlength: 50 },
    email: {
      type: String,
      default: null,
      trim: true,
      lowercase: true,
      maxlength: 254,
      validate: {
        validator: (value) => value === null || EMAIL_PATTERN.test(value),
        message: "email must be a valid email address"
      }
    },
    vehicle: {
      type: {
        type: String,
        default: null,
        trim: true,
        maxlength: 30
      },
      make: { type: String, default: null, trim: true, maxlength: 50 },
      model: { type: String, default: null, trim: true, maxlength: 50 },
      color: { type: String, default: null, trim: true, maxlength: 30 },
      registrationNumber: { type: String, default: null, trim: true, maxlength: 20 },
      year: { type: Number, default: null, min: 1900, max: 2100 }
    },
    documents: {
      drivingLicense: { type: String, default: null, maxlength: 512 },
      vehicleRegistration: { type: String, default: null, maxlength: 512 },
      insurance: { type: String, default: null, maxlength: 512 },
      profilePhoto: { type: String, default: null, maxlength: 512 }
    },
    isVerified: { type: Boolean, default: false },
    isOnline: { type: Boolean, default: false },
    isAvailable: { type: Boolean, default: false },
    activeRideId: { type: String, default: null },
    location: {
      latitude: { type: Number, min: -90, max: 90, default: null },
      longitude: { type: Number, min: -180, max: 180, default: null },
      updatedAt: { type: Date, default: null }
    }
  },
  { timestamps: true }
);

export const Driver = mongoose.models.Driver || mongoose.model("Driver", driverSchema);
