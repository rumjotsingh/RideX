import assert from "node:assert/strict";
import { test } from "node:test";
import { createDriverService } from "../src/services/driverService.js";

test("driver profile distinguishes online intent from active-ride availability", async () => {
  const service = createDriverService({
    findOneAndUpdate: async () => ({
      id: "driver-1",
      phone: "+919876543210",
      isOnline: true,
      isAvailable: false
    })
  });

  const profile = await service.getProfile("+919876543210");

  assert.equal(profile.isOnline, true);
  assert.equal(profile.isAvailable, false);
});
