const PROFILE_FIELDS = new Set(["firstName", "lastName", "email"]);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME_MAX_LENGTH = 50;
const EMAIL_MAX_LENGTH = 254;

function validateProfileUpdate(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return "A profile update object is required";
  }

  const fields = Object.keys(body);
  if (fields.length === 0) {
    return "At least one profile field is required";
  }

  const unknownField = fields.find((field) => !PROFILE_FIELDS.has(field));
  if (unknownField) {
    return `Unknown profile field: ${unknownField}`;
  }

  for (const field of ["firstName", "lastName"]) {
    if (field in body) {
      if (typeof body[field] !== "string" || !body[field].trim()) {
        return `${field} must be a non-empty string`;
      }
      if (body[field].trim().length > NAME_MAX_LENGTH) {
        return `${field} must be ${NAME_MAX_LENGTH} characters or fewer`;
      }
    }
  }

  if ("email" in body && body.email !== null) {
    if (
      typeof body.email !== "string" ||
      body.email.length > EMAIL_MAX_LENGTH ||
      !EMAIL_PATTERN.test(body.email.trim())
    ) {
      return "email must be a valid email address or null";
    }
  }

  return null;
}

export function createUserController(userService) {
  return {
    getMe: async (req, res, next) => {
      try {
        const user = await userService.getProfile(req.authUser.phone);
        return res.status(200).json({ user });
      } catch (error) {
        return next(error);
      }
    },

    updateMe: async (req, res, next) => {
      const errorMessage = validateProfileUpdate(req.body);
      if (errorMessage) {
        return res.status(400).json({ error: errorMessage });
      }

      const changes = Object.fromEntries(
        Object.entries(req.body).map(([field, value]) => [
          field,
          typeof value === "string" ? value.trim() : value
        ])
      );

      try {
        const user = await userService.updateProfile(req.authUser.phone, changes);
        return res.status(200).json({ user });
      } catch (error) {
        return next(error);
      }
    }
  };
}
