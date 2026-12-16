import { describe, expect, it } from "vitest";
import { registerSchema, updateProfileSchema } from "./auth.schemas.js";

describe("auth schemas", () => {
  it("accepts a valid registration payload and normalizes email", () => {
    const parsed = registerSchema.parse({
      firstName: "Ada",
      lastName: "Okafor",
      email: "  Ada@Example.COM ",
      password: "Password1",
      confirmPassword: "Password1",
    });
    expect(parsed.email).toBe("ada@example.com");
  });

  it("rejects mismatched password confirmation", () => {
    const result = registerSchema.safeParse({
      firstName: "Ada",
      lastName: "Okafor",
      email: "ada@example.com",
      password: "Password1",
      confirmPassword: "Password2",
    });
    expect(result.success).toBe(false);
  });

  it("validates Nigerian phone numbers when countryCode is NG", () => {
    expect(
      updateProfileSchema.safeParse({ countryCode: "NG", phoneNumber: "+2348012345678" }).success
    ).toBe(true);
    expect(
      updateProfileSchema.safeParse({ countryCode: "NG", phoneNumber: "08012345678" }).success
    ).toBe(true);
    expect(
      updateProfileSchema.safeParse({ countryCode: "NG", phoneNumber: "12345" }).success
    ).toBe(false);
  });

  it("validates expectedSalaryDay range 1..31", () => {
    expect(updateProfileSchema.safeParse({ expectedSalaryDay: 25 }).success).toBe(true);
    expect(updateProfileSchema.safeParse({ expectedSalaryDay: 0 }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ expectedSalaryDay: 32 }).success).toBe(false);
  });
});
