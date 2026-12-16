import { describe, expect, test } from "bun:test";
import { ResponseMeSessionSchema } from "./me.schema.js";

const valid = {
  sub: "u-1",
  email: "rina@example.test",
  name: "Rina",
  is_system: false,
  division: "gudang",
  position: "staff",
  permissions: ["ticketing:role:requester"],
  erp_profile_url: "https://erp.example.test/me",
  erp_web_url: "https://erp.example.test",
  role: "requester",
};

describe("ResponseMeSessionSchema", () => {
  test("accepts each role and null", () => {
    for (const role of ["requester", "it_staff", "it_admin", null]) {
      expect(ResponseMeSessionSchema.safeParse({ ...valid, role }).success).toBe(true);
    }
  });

  test("requires the role field: null means no role, a missing field is an error", () => {
    const { role: _role, ...withoutRole } = valid;
    expect(ResponseMeSessionSchema.safeParse(withoutRole).success).toBe(false);
  });

  test("rejects a role outside the three roles", () => {
    for (const role of ["admin", "IT_ADMIN", "", 1]) {
      expect(ResponseMeSessionSchema.safeParse({ ...valid, role }).success).toBe(false);
    }
  });

  test("stays strict: an unknown key is refused", () => {
    expect(ResponseMeSessionSchema.safeParse({ ...valid, token: "x" }).success).toBe(false);
  });
});
