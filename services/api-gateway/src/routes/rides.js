import { Router } from "express";
import { createAuthenticate } from "../middleware/authenticate.js";

async function forwardRideRequest(req, res, next) {
  const target = `${process.env.RIDE_SERVICE_URL || "http://localhost:3002"}${req.originalUrl}`;
  try {
    const response = await fetch(target, {
      method: req.method,
      headers: {
        Authorization: req.get("authorization"),
        ...(req.body && Object.keys(req.body).length ? { "Content-Type": "application/json" } : {})
      },
      ...(req.body && Object.keys(req.body).length ? { body: JSON.stringify(req.body) } : {})
    });
    const body = response.status === 204 ? null : await response.json();
    return res.status(response.status).json(body);
  } catch (error) {
    error.statusCode = 502;
    return next(error);
  }
}

export function createRideProxyRouter(authService) {
  const router = Router();
  const authenticate = createAuthenticate(authService);

  router.post("/", authenticate, forwardRideRequest);
  router.get("/history", authenticate, forwardRideRequest);
  router.get("/:rideId", authenticate, forwardRideRequest);
  router.post("/:rideId/accept", authenticate, forwardRideRequest);
  router.patch("/:rideId/status", authenticate, forwardRideRequest);
  router.post("/:rideId/cancel", authenticate, forwardRideRequest);

  return router;
}
