import { Router } from "express";
import { createAuthController } from "../controllers/authController.js";
import { createAuthenticate } from "../middleware/authenticate.js";

export function createAuthRouter(authService, onLogout) {
  const router = Router();
  const authenticate = createAuthenticate(authService);
  const controller = createAuthController(authService, onLogout);

  router.post("/send-otp", controller.sendOtp);
  router.post("/verify-otp", controller.verifyOtp);
  router.post("/logout", authenticate, controller.logout);

  return router;
}
