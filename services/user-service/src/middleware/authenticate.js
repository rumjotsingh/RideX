import { sessionKey, verifyAccessToken } from "../../../../shared/auth/jwt.js";

export function createAuthenticate(redisClient, jwtSecret = process.env.JWT_SECRET) {
  return async function authenticate(req, res, next) {
    const authorization = req.get("authorization") ?? "";
    const match = /^Bearer (\S{1,4096})$/.exec(authorization);

    if (!match) {
      return res.status(401).json({ error: "Authentication required" });
    }

    try {
      const claims = verifyAccessToken(match[1], jwtSecret);
      if (!claims) {
        return res.status(401).json({ error: "Invalid or expired session" });
      }
      const key = sessionKey(match[1]);
      const sessionValue = await redisClient.get(key);
      if (!sessionValue) {
        return res.status(401).json({ error: "Invalid or expired session" });
      }

      const session = JSON.parse(sessionValue);
      if (typeof session.phone !== "string" || session.phone !== claims.phone) {
        return res.status(401).json({ error: "Invalid or expired session" });
      }

      req.authUser = { phone: session.phone, id: session.phone };
      return next();
    } catch (error) {
      return next(error);
    }
  };
}
