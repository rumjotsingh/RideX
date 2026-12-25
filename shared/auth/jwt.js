import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";

const ISSUER = "ridex-auth";
const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

function getSecret(secret = process.env.JWT_SECRET) {
  if (typeof secret !== "string" || secret.length < 32) {
    throw new Error("JWT_SECRET must be configured with at least 32 characters");
  }
  return secret;
}

function encode(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function signature(input, secret) {
  return createHmac("sha256", secret).update(input).digest();
}

export function createAccessToken(phone, secret) {
  const key = getSecret(secret);
  const issuedAt = Math.floor(Date.now() / 1000);
  const header = encode({ alg: "HS256", typ: "JWT" });
  const payload = encode({
    iss: ISSUER,
    sub: phone,
    phone,
    jti: randomUUID(),
    iat: issuedAt,
    exp: issuedAt + TOKEN_TTL_SECONDS
  });
  const content = `${header}.${payload}`;
  return `${content}.${signature(content, key).toString("base64url")}`;
}

export function verifyAccessToken(token, secret) {
  const key = getSecret(secret);
  if (typeof token !== "string") return null;

  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) {
    return null;
  }

  try {
    const header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    const providedSignature = Buffer.from(parts[2], "base64url");
    const expectedSignature = signature(`${parts[0]}.${parts[1]}`, key);
    const now = Math.floor(Date.now() / 1000);
    if (
      header.alg !== "HS256" ||
      header.typ !== "JWT" ||
      providedSignature.length !== expectedSignature.length ||
      !timingSafeEqual(providedSignature, expectedSignature) ||
      payload.iss !== ISSUER ||
      typeof payload.sub !== "string" ||
      payload.phone !== payload.sub ||
      !Number.isInteger(payload.exp) ||
      payload.exp <= now
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function digestToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

export function sessionKey(token) {
  return `auth:session:${digestToken(token)}`;
}

export function assertJwtConfiguration(secret) {
  getSecret(secret);
}

export { TOKEN_TTL_SECONDS };
