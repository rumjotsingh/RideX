import { createHash, randomBytes, randomInt } from "node:crypto";

const VERIFY_OTP_SCRIPT = `
local stored_code = redis.call("HGET", KEYS[1], "code")
if not stored_code then
  return -1
end
if stored_code ~= ARGV[1] then
  local attempts = redis.call("HINCRBY", KEYS[1], "attempts", 1)
  if attempts >= tonumber(ARGV[2]) then
    redis.call("DEL", KEYS[1])
    return -2
  end
  return 0
end
redis.call("DEL", KEYS[1])
return 1
`;

const OTP_TTL_SECONDS = 5 * 60;
const OTP_COOLDOWN_SECONDS = 60;
const OTP_MAX_ATTEMPTS = 5;
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

function digest(value) {
  return createHash("sha256").update(value).digest("hex");
}

export function createAuthService(redisClient) {
  async function sendOtp(phone) {
    const cooldownKey = `auth:otp-cooldown:${phone}`;
    const accepted = await redisClient.set(cooldownKey, "1", {
      EX: OTP_COOLDOWN_SECONDS,
      NX: true
    });

    if (accepted !== "OK") {
      return { status: "cooldown" };
    }

    const code = String(randomInt(100000, 1000000));
    const otpKey = `auth:otp:${phone}`;

    await redisClient
      .multi()
      .hSet(otpKey, { code, attempts: "0" })
      .expire(otpKey, OTP_TTL_SECONDS)
      .exec();

    return { status: "sent", code };
  }

  async function verifyOtp(phone, code) {
    const result = Number(
      await redisClient.eval(VERIFY_OTP_SCRIPT, {
        keys: [`auth:otp:${phone}`],
        arguments: [code, String(OTP_MAX_ATTEMPTS)]
      })
    );

    if (result !== 1) {
      return { status: "invalid" };
    }

    const token = randomBytes(32).toString("base64url");
    const sessionKey = `auth:session:${digest(token)}`;
    const session = { phone, createdAt: new Date().toISOString() };

    await redisClient.set(sessionKey, JSON.stringify(session), {
      EX: SESSION_TTL_SECONDS
    });

    return {
      status: "verified",
      token,
      expiresIn: SESSION_TTL_SECONDS,
      user: { phone }
    };
  }

  async function getSession(token) {
    const sessionKey = `auth:session:${digest(token)}`;
    const value = await redisClient.get(sessionKey);
    return value ? { key: sessionKey, data: JSON.parse(value) } : null;
  }

  async function logout(sessionKey) {
    await redisClient.del(sessionKey);
  }

  return { sendOtp, verifyOtp, getSession, logout };
}
