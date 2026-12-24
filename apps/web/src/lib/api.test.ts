import { describe, expect, it } from "vitest";
import { ApiError, getApiBaseUrl, sanitizeApiErrorMessage } from "./api";

describe("api client helpers", () => {
  it("normalizes default API base URL without trailing slash", () => {
    expect(getApiBaseUrl()).toBe("http://localhost:4000/api/v1");
  });

  it("constructs ApiError with status, code, and optional requestId", () => {
    const err = new ApiError(403, "KYC_REQUIRED", "Complete KYC first", undefined, "req_123456");
    expect(err.status).toBe(403);
    expect(err.code).toBe("KYC_REQUIRED");
    expect(err.message).toBe("Complete KYC first");
    expect(err.requestId).toBe("req_123456");
  });

  it("sanitizes 5xx, provider, and technical error messages", () => {
    expect(
      sanitizeApiErrorMessage(
        400,
        "PAYMENT_PROVIDER_ERROR",
        "This API endpoint has been deprecated. Please migrate to /api/v2/disbursements/account/validate"
      )
    ).toBe("Payment service is temporarily unavailable. Please try again shortly.");

    expect(
      sanitizeApiErrorMessage(500, "INTERNAL_SERVER_ERROR", "PrismaClientKnownRequestError")
    ).toBe("Something went wrong on our end. Please try again shortly.");

    expect(
      sanitizeApiErrorMessage(400, "REQUEST_FAILED", "Monnify /api/v1/foo deprecated")
    ).toBe("Unable to complete your request. Please check your input and try again.");

    expect(sanitizeApiErrorMessage(400, "INVALID_CREDENTIALS", "Invalid email or password.")).toBe(
      "Invalid email or password."
    );
  });
});
