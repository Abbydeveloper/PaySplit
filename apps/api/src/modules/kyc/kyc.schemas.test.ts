import { describe, expect, it } from "vitest";
import { submitIdentitySchema } from "./kyc.schemas.js";

describe("KYC schemas", () => {
  it("accepts valid 11-digit BVN and NIN", () => {
    expect(submitIdentitySchema.safeParse({ idType: "BVN", idNumber: "22345678901" }).success).toBe(
      true
    );
    expect(submitIdentitySchema.safeParse({ idType: "NIN", idNumber: "12345678901" }).success).toBe(
      true
    );
  });

  it("rejects non-11-digit BVN or NIN", () => {
    expect(submitIdentitySchema.safeParse({ idType: "BVN", idNumber: "12345" }).success).toBe(false);
    expect(submitIdentitySchema.safeParse({ idType: "NIN", idNumber: "1234567890a" }).success).toBe(
      false
    );
  });

  it("accepts international passport with YYYY-MM-DD dateOfBirth", () => {
    expect(
      submitIdentitySchema.safeParse({
        idType: "PASSPORT",
        idNumber: "A12345678",
        dateOfBirth: "1995-04-12",
      }).success
    ).toBe(true);
  });
});
