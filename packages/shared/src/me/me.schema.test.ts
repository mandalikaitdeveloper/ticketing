import { describe, expect, test } from "bun:test";
import { ResponseMeSessionSchema } from "./me.schema.js";

const valid = {
  sub: "u-1",
  email: "rina@example.test",
  name: "Rina",
  is_system: false,
  division: "gudang",
  position: "staff",
  permissions: ["ticketing:ticket:create", "ticketing:ticket:read-own"],
  erp_profile_url: "https://erp.example.test/me",
  erp_web_url: "https://erp.example.test",
};

describe("ResponseMeSessionSchema", () => {
  test("accepts the key list and has no role field (AC16)", () => {
    expect(ResponseMeSessionSchema.safeParse(valid).success).toBe(true);
    expect("role" in ResponseMeSessionSchema.shape).toBe(false);
  });

  test("accepts an empty key list: a person without a key still reads /me (AC17)", () => {
    expect(ResponseMeSessionSchema.safeParse({ ...valid, permissions: [] }).success).toBe(true);
  });

  test("refuses a role field: the schema stays strict (AC16)", () => {
    for (const role of ["requester", null]) {
      expect(ResponseMeSessionSchema.safeParse({ ...valid, role }).success).toBe(false);
    }
  });

  test("stays strict: an unknown key is refused", () => {
    expect(ResponseMeSessionSchema.safeParse({ ...valid, token: "x" }).success).toBe(false);
  });
});
