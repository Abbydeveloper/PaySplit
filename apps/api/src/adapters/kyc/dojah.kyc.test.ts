import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { DojahKycAdapter, normalizeDojahStatus } from "./dojah.kyc.js";
import { getVerificationProviderForCountry } from "./region-router.js";

describe("KYC region router and Dojah adapter", () => {
  it("routes NG to Dojah and US/GB to International adapter", () => {
    expect(getVerificationProviderForCountry("NG").name).toBe("dojah");
    expect(getVerificationProviderForCountry("US").name).toBe("international-review");
    expect(() => getVerificationProviderForCountry("ZZ")).toThrow();
  });

  it("normalizes Dojah verification statuses consistently", () => {
    expect(normalizeDojahStatus("Completed")).toBe("APPROVED");
    expect(normalizeDojahStatus("failed")).toBe("REJECTED");
    expect(normalizeDojahStatus("pending_review")).toBe("PENDING_REVIEW");
    expect(normalizeDojahStatus("retry")).toBe("ACTION_REQUIRED");
    expect(normalizeDojahStatus("unknown")).toBe("IN_PROGRESS");
  });

  it("verifies HMAC-SHA256 webhook signatures safely", () => {
    process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/paysplit";
    process.env.DOJAH_WEBHOOK_SECRET = "test-webhook-secret-key";

    const adapter = new DojahKycAdapter();
    const raw = Buffer.from(JSON.stringify({ reference_id: "ref-1", status: "approved" }));
    const validSig = crypto.createHmac("sha256", "test-webhook-secret-key").update(raw).digest("hex");

    expect(adapter.verifyWebhookSignature(raw, validSig)).toBe(true);
    expect(adapter.verifyWebhookSignature(raw, "0000deadbeef")).toBe(false);
    expect(adapter.verifyWebhookSignature(raw, undefined)).toBe(false);
  });
});
