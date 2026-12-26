const PHONE_PATTERN = /^\+[1-9]\d{7,14}$/;
const OTP_PATTERN = /^\d{6}$/;

export function createAuthController(authService, onLogout = async () => {}) {
  return {
    sendOtp: async (req, res, next) => {
      const { phone } = req.body ?? {};
      if (typeof phone !== "string" || !PHONE_PATTERN.test(phone)) {
        return res.status(400).json({ error: "A valid phone number is required" });
      }

      try {
        const result = await authService.sendOtp(phone);
        if (result.status === "cooldown") {
          return res.status(429).json({ error: "Please wait before requesting another code" });
        }

        console.info(`OTP for ${phone}: ${result.code}`);
        return res.status(202).json({
          message: "Verification code sent",
          otp: result.code
        });
      } catch (error) {
        return next(error);
      }
    },

    verifyOtp: async (req, res, next) => {
      const { phone, otp } = req.body ?? {};
      if (
        typeof phone !== "string" ||
        !PHONE_PATTERN.test(phone) ||
        typeof otp !== "string" ||
        !OTP_PATTERN.test(otp)
      ) {
        return res.status(400).json({ error: "A valid phone number and six-digit OTP are required" });
      }

      try {
        const result = await authService.verifyOtp(phone, otp);
        if (result.status !== "verified") {
          return res.status(401).json({ error: "Invalid or expired verification code" });
        }
        return res.status(200).json({
          token: result.token,
          tokenType: "Bearer",
          expiresIn: result.expiresIn,
          user: result.user
        });
      } catch (error) {
        return next(error);
      }
    },

    logout: async (req, res, next) => {
      try {
        await authService.logout(req.authSession.key);
        await onLogout(req.authSession.data.phone);
        return res.status(204).end();
      } catch (error) {
        return next(error);
      }
    }
  };
}
