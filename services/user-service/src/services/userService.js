import { User } from "../models/User.js";

function toProfile(user) {
  return {
    id: user.id,
    phone: user.phone,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
}

export function createUserService(userModel = User) {
  async function getProfile(phone) {
    const user = await userModel.findOneAndUpdate(
      { phone },
      { $setOnInsert: { phone } },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true, runValidators: true }
    );
    return toProfile(user);
  }

  async function updateProfile(phone, changes) {
    const user = await userModel.findOneAndUpdate(
      { phone },
      { $set: changes, $setOnInsert: { phone } },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true, runValidators: true }
    );
    return toProfile(user);
  }

  return { getProfile, updateProfile };
}
