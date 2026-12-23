export function createAuthenticate(authService) {
  return async function authenticate(req, res, next) {
    const authorization = req.get("authorization") ?? "";
    const match = /^Bearer ([A-Za-z0-9_-]+)$/.exec(authorization);

    if (!match) {
      return res.status(401).json({ error: "Authentication required" });
    }

    try {
      const session = await authService.getSession(match[1]);
      if (!session) {
        return res.status(401).json({ error: "Invalid or expired session" });
      }

      req.authSession = session;
      return next();
    } catch (error) {
      return next(error);
    }
  };
}
