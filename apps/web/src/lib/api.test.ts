import { describe, expect, it } from "vitest";
import { ApiError, getApiBaseUrl } from "./api";

describe("api client helpers", () => {
  it("normalizes default API base URL without trailing slash", () => {
    expect(getApiBaseUrl()).toBe("http://localhost:4000/api/v1");
  });

  it("constructs ApiError with status and code", () => {
    const err = new ApiError(403, "KYC_REQUIRED", "Complete KYC first");
    expect(err.status).toBe(403);
    expect(err.code).toBe("KYC_REQUIRED");
    expect(err.message).toBe("Complete KYC first");
  });
});
