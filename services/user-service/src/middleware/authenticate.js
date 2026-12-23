import { createHash } from "node:crypto";

function sessionKey(token) {
  const digest = createHash("sha256").update(token).digest("hex");
  return `auth:session:${digest}`;
}

export function createAuthenticate(redisClient) {
  return async function authenticate(req, res, next) {
    const authorization = req.get("authorization") ?? "";
    const match = /^Bearer ([A-Za-z0-9_-]+)$/.exec(authorization);

    if (!match) {
      return res.status(401).json({ error: "Authentication required" });
    }

    try {
      const sessionValue = await redisClient.get(sessionKey(match[1]));
      if (!sessionValue) {
        return res.status(401).json({ error: "Invalid or expired session" });
      }

      const session = JSON.parse(sessionValue);
      if (typeof session.phone !== "string") {
        return res.status(401).json({ error: "Invalid or expired session" });
      }

      req.authUser = { phone: session.phone };
      return next();
    } catch (error) {
      return next(error);
    }
  };
}
