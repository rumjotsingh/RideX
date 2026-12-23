import { Router } from "express";
import { createUserController } from "../controllers/userController.js";
import { createAuthenticate } from "../middleware/authenticate.js";

export function createUserRouter({ redisClient, userService }) {
  const router = Router();
  const authenticate = createAuthenticate(redisClient);
  const controller = createUserController(userService);

  router.get("/me", authenticate, controller.getMe);
  router.patch("/me", authenticate, controller.updateMe);

  return router;
}
