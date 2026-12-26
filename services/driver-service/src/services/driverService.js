import { Driver } from "../models/Driver.js";

function toDriverProfile(driver) {
  return {
    id: driver.id,
    phone: driver.phone,
    firstName: driver.firstName,
    lastName: driver.lastName,
    email: driver.email,
    vehicle: driver.vehicle,
    documents: driver.documents,
    isVerified: driver.isVerified,
    isOnline: driver.isOnline,
    isAvailable: driver.isAvailable,
    location: driver.location,
    createdAt: driver.createdAt,
    updatedAt: driver.updatedAt
  };
}

export function createDriverService(driverModel = Driver) {
  async function getProfile(phone) {
    const driver = await driverModel.findOneAndUpdate(
      { phone },
      { $setOnInsert: { phone } },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true, runValidators: true }
    );
    return toDriverProfile(driver);
  }

  async function updateProfile(phone, changes) {
    const $set = {};
    for (const [field, value] of Object.entries(changes)) {
      if (field === "vehicle" || field === "documents") {
        for (const [nestedField, nestedValue] of Object.entries(value)) {
          $set[`${field}.${nestedField}`] = nestedValue;
        }
      } else {
        $set[field] = value;
      }
    }

    const driver = await driverModel.findOneAndUpdate(
      { phone },
      { $set, $setOnInsert: { phone } },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true, runValidators: true }
    );
    return toDriverProfile(driver);
  }

  async function updateAvailability(phone, isAvailable) {
    await driverModel.findOneAndUpdate(
      { phone },
      { $set: { isOnline: isAvailable }, $setOnInsert: { phone } },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true, runValidators: true }
    );

    if (isAvailable) {
      await driverModel.findOneAndUpdate(
        { phone, activeRideId: null },
        { $set: { isAvailable: true } },
        { returnDocument: "after", runValidators: true }
      );
    } else {
      await driverModel.findOneAndUpdate(
        { phone },
        { $set: { isAvailable: false } },
        { returnDocument: "after", runValidators: true }
      );
    }

    return getProfile(phone);
  }

  async function updateLocation(phone, location) {
    const driver = await driverModel.findOneAndUpdate(
      { phone },
      {
        $set: {
          "location.latitude": location.latitude,
          "location.longitude": location.longitude,
          "location.updatedAt": new Date()
        },
        $setOnInsert: { phone }
      },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true, runValidators: true }
    );
    return toDriverProfile(driver);
  }

  return { getProfile, updateProfile, updateAvailability, updateLocation };
}
