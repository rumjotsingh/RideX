import { Router } from "express";
import { createDriverController } from "../controllers/driverController.js";
import { createAuthenticate } from "../middleware/authenticate.js";

export function createDriverRouter({ redisClient, driverService }) {
  const router = Router();
  const authenticate = createAuthenticate(redisClient);
  const controller = createDriverController(driverService);

  router.get("/me", authenticate, controller.getMe);
  router.patch("/me", authenticate, controller.updateMe);
  router.patch("/availability", authenticate, controller.updateAvailability);
  router.patch("/location", authenticate, controller.updateLocation);

  return router;
}
