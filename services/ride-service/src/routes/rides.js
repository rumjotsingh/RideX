import { Router } from "express";
import { createRideController } from "../controllers/rideController.js";
import { createAuthenticate } from "../middleware/authenticate.js";

export function createRideRouter({ redisClient, rideService }) {
  const router = Router();
  const authenticate = createAuthenticate(redisClient);
  const controller = createRideController(rideService);

  router.post("/", authenticate, controller.create);
  router.get("/history", authenticate, controller.history);
  router.get("/:rideId", authenticate, controller.get);
  router.post("/:rideId/accept", authenticate, controller.accept);
  router.patch("/:rideId/status", authenticate, controller.updateStatus);
  router.post("/:rideId/cancel", authenticate, controller.cancel);

  return router;
}
