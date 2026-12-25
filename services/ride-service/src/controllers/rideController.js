const RIDE_TYPES = new Set(["bike", "auto", "mini", "xl"]);
const PAYMENT_METHODS = new Set(["cash", "upi"]);
const STATUS_UPDATES = new Set(["arrived", "in_progress", "completed"]);
const PLACE_FIELDS = new Set(["address", "latitude", "longitude"]);
const REQUEST_FIELDS = new Set(["pickup", "dropoff", "rideType", "estimatedFare", "paymentMethod"]);

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validatePlace(value, field) {
  if (!isObject(value)) {
    return `${field} must be an object`;
  }
  const unknownField = Object.keys(value).find((key) => !PLACE_FIELDS.has(key));
  if (unknownField) {
    return `Unknown ${field} field: ${unknownField}`;
  }
  if (typeof value.address !== "string" || !value.address.trim() || value.address.trim().length > 300) {
    return `${field}.address must be a non-empty string of 300 characters or fewer`;
  }

  const hasLatitude = Object.hasOwn(value, "latitude");
  const hasLongitude = Object.hasOwn(value, "longitude");
  if (hasLatitude !== hasLongitude) {
    return `${field} latitude and longitude must be provided together`;
  }
  if (
    hasLatitude &&
    (
      typeof value.latitude !== "number" ||
      !Number.isFinite(value.latitude) ||
      value.latitude < -90 ||
      value.latitude > 90 ||
      typeof value.longitude !== "number" ||
      !Number.isFinite(value.longitude) ||
      value.longitude < -180 ||
      value.longitude > 180
    )
  ) {
    return `${field} must contain valid latitude and longitude coordinates`;
  }

  return {
    address: value.address.trim(),
    latitude: hasLatitude ? value.latitude : null,
    longitude: hasLongitude ? value.longitude : null
  };
}

function validateRideRequest(body) {
  if (!isObject(body)) {
    return "A ride request object is required";
  }
  const unknownField = Object.keys(body).find((field) => !REQUEST_FIELDS.has(field));
  if (unknownField) {
    return `Unknown ride field: ${unknownField}`;
  }

  const pickup = validatePlace(body.pickup, "pickup");
  if (typeof pickup === "string") return pickup;
  const dropoff = validatePlace(body.dropoff, "dropoff");
  if (typeof dropoff === "string") return dropoff;

  if (typeof body.rideType !== "string" || !RIDE_TYPES.has(body.rideType.trim().toLowerCase())) {
    return "rideType must be bike, auto, mini, or xl";
  }
  if (
    Object.hasOwn(body, "estimatedFare") &&
    body.estimatedFare !== null &&
    (typeof body.estimatedFare !== "number" || !Number.isFinite(body.estimatedFare) || body.estimatedFare < 0)
  ) {
    return "estimatedFare must be a non-negative number or null";
  }

  let paymentMethod = null;
  if (Object.hasOwn(body, "paymentMethod") && body.paymentMethod !== null) {
    if (typeof body.paymentMethod !== "string" || !PAYMENT_METHODS.has(body.paymentMethod.trim().toLowerCase())) {
      return "paymentMethod must be cash, upi, or null";
    }
    paymentMethod = body.paymentMethod.trim().toLowerCase();
  }

  return {
    pickup,
    dropoff,
    rideType: body.rideType.trim().toLowerCase(),
    estimatedFare: body.estimatedFare ?? null,
    paymentMethod
  };
}

function validRideId(rideId) {
  return /^[a-f\d]{24}$/i.test(rideId);
}

export function createRideController(rideService) {
  return {
    create: async (req, res, next) => {
      const details = validateRideRequest(req.body);
      if (typeof details === "string") {
        return res.status(400).json({ error: details });
      }

      try {
        const ride = await rideService.createRide(req.authUser.phone, details);
        return res.status(201).json({ ride });
      } catch (error) {
        return next(error);
      }
    },

    history: async (req, res, next) => {
      try {
        const rides = await rideService.getRideHistory(req.authUser.phone);
        return res.status(200).json({ rides });
      } catch (error) {
        return next(error);
      }
    },

    get: async (req, res, next) => {
      if (!validRideId(req.params.rideId)) {
        return res.status(400).json({ error: "rideId must be a valid ID" });
      }
      try {
        const ride = await rideService.getRide(req.authUser.phone, req.params.rideId);
        return res.status(200).json({ ride });
      } catch (error) {
        return next(error);
      }
    },

    accept: async (req, res, next) => {
      if (!validRideId(req.params.rideId)) {
        return res.status(400).json({ error: "rideId must be a valid ID" });
      }
      try {
        const ride = await rideService.acceptRide(req.authUser.phone, req.params.rideId);
        return res.status(200).json({ ride });
      } catch (error) {
        return next(error);
      }
    },

    updateStatus: async (req, res, next) => {
      if (!validRideId(req.params.rideId)) {
        return res.status(400).json({ error: "rideId must be a valid ID" });
      }
      if (!isObject(req.body) || !STATUS_UPDATES.has(req.body.status)) {
        return res.status(400).json({ error: "status must be arrived, in_progress, or completed" });
      }
      try {
        const ride = await rideService.updateRideStatus(req.authUser.phone, req.params.rideId, req.body.status);
        return res.status(200).json({ ride });
      } catch (error) {
        return next(error);
      }
    },

    cancel: async (req, res, next) => {
      if (!validRideId(req.params.rideId)) {
        return res.status(400).json({ error: "rideId must be a valid ID" });
      }
      try {
        const ride = await rideService.cancelRide(req.authUser.phone, req.params.rideId);
        return res.status(200).json({ ride });
      } catch (error) {
        return next(error);
      }
    }
  };
}
