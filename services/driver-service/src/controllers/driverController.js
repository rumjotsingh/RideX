const PROFILE_FIELDS = new Set(["firstName", "lastName", "email", "vehicle", "documents"]);
const VEHICLE_FIELDS = new Set(["type", "make", "model", "color", "registrationNumber", "year"]);
const DOCUMENT_FIELDS = new Set(["drivingLicense", "vehicleRegistration", "insurance", "profilePhoto"]);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TEXT_LIMITS = {
  firstName: 50,
  lastName: 50,
  type: 30,
  make: 50,
  model: 50,
  color: 30,
  registrationNumber: 20
};

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validateText(value, field, maxLength) {
  if (typeof value !== "string" || !value.trim()) {
    return `${field} must be a non-empty string`;
  }
  if (value.trim().length > maxLength) {
    return `${field} must be ${maxLength} characters or fewer`;
  }
  return null;
}

function validateProfileUpdate(body) {
  if (!isObject(body)) {
    return "A profile update object is required";
  }
  if (Object.keys(body).length === 0) {
    return "At least one driver or vehicle field is required";
  }

  const unknownField = Object.keys(body).find((field) => !PROFILE_FIELDS.has(field));
  if (unknownField) {
    return `Unknown driver field: ${unknownField}`;
  }

  const changes = {};
  for (const field of ["firstName", "lastName"]) {
    if (field in body) {
      const error = validateText(body[field], field, TEXT_LIMITS[field]);
      if (error) return error;
      changes[field] = body[field].trim();
    }
  }

  if ("email" in body && body.email !== null) {
    if (typeof body.email !== "string" || body.email.length > 254 || !EMAIL_PATTERN.test(body.email.trim())) {
      return "email must be a valid email address or null";
    }
    changes.email = body.email.trim().toLowerCase();
  } else if ("email" in body) {
    changes.email = null;
  }

  if ("vehicle" in body) {
    if (!isObject(body.vehicle) || Object.keys(body.vehicle).length === 0) {
      return "vehicle must contain at least one vehicle field";
    }
    const unknownVehicleField = Object.keys(body.vehicle).find((field) => !VEHICLE_FIELDS.has(field));
    if (unknownVehicleField) {
      return `Unknown vehicle field: ${unknownVehicleField}`;
    }

    const vehicle = {};
    for (const [field, value] of Object.entries(body.vehicle)) {
      if (field === "year") {
        if (!Number.isInteger(value) || value < 1900 || value > 2100) {
          return "vehicle.year must be a valid year";
        }
        vehicle[field] = value;
      } else {
        const error = validateText(value, `vehicle.${field}`, TEXT_LIMITS[field]);
        if (error) return error;
        vehicle[field] = value.trim();
      }
    }
    changes.vehicle = vehicle;
  }

  if ("documents" in body) {
    if (!isObject(body.documents) || Object.keys(body.documents).length === 0) {
      return "documents must contain at least one document";
    }
    const unknownDocumentField = Object.keys(body.documents).find((field) => !DOCUMENT_FIELDS.has(field));
    if (unknownDocumentField) {
      return `Unknown document field: ${unknownDocumentField}`;
    }
    const documents = {};
    for (const [field, value] of Object.entries(body.documents)) {
      if (value !== null && (typeof value !== "string" || value.length > 512)) {
        return `documents.${field} must be a file name or null`;
      }
      documents[field] = typeof value === "string" ? value.trim() : null;
    }
    changes.documents = documents;
  }

  return { changes };
}

export function createDriverController(driverService) {
  return {
    getMe: async (req, res, next) => {
      try {
        const driver = await driverService.getProfile(req.authUser.phone);
        return res.status(200).json({ driver });
      } catch (error) {
        return next(error);
      }
    },

    updateMe: async (req, res, next) => {
      const validation = validateProfileUpdate(req.body);
      if (typeof validation === "string") {
        return res.status(400).json({ error: validation });
      }

      try {
        const driver = await driverService.updateProfile(req.authUser.phone, validation.changes);
        return res.status(200).json({ driver });
      } catch (error) {
        return next(error);
      }
    },

    updateAvailability: async (req, res, next) => {
      if (!isObject(req.body) || typeof req.body.isAvailable !== "boolean") {
        return res.status(400).json({ error: "isAvailable must be a boolean" });
      }

      try {
        const driver = await driverService.updateAvailability(req.authUser.phone, req.body.isAvailable);
        return res.status(200).json({ driver });
      } catch (error) {
        return next(error);
      }
    },

    updateLocation: async (req, res, next) => {
      const { latitude, longitude } = req.body ?? {};
      if (
        !isObject(req.body) ||
        typeof latitude !== "number" ||
        !Number.isFinite(latitude) ||
        latitude < -90 ||
        latitude > 90 ||
        typeof longitude !== "number" ||
        !Number.isFinite(longitude) ||
        longitude < -180 ||
        longitude > 180
      ) {
        return res.status(400).json({ error: "A valid latitude and longitude are required" });
      }

      try {
        const driver = await driverService.updateLocation(req.authUser.phone, { latitude, longitude });
        return res.status(200).json({ driver });
      } catch (error) {
        return next(error);
      }
    }
  };
}
