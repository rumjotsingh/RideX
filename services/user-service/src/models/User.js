import mongoose from "mongoose";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+[1-9]\d{7,14}$/;

const userSchema = new mongoose.Schema(
  {
    phone: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      trim: true,
      match: PHONE_PATTERN
    },
    firstName: {
      type: String,
      default: null,
      trim: true,
      maxlength: 50
    },
    lastName: {
      type: String,
      default: null,
      trim: true,
      maxlength: 50
    },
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
    }
  },
  { timestamps: true }
);

export const User = mongoose.models.User || mongoose.model("User", userSchema);
