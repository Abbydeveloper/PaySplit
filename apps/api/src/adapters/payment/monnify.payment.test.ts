import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  MonnifyPaymentAdapter,
  koboToNaira,
  nairaToKobo,
  normalizeMonnifyTransferStatus,
  toMonnifyReference,
} from "./monnify.payment.js";

describe("MonnifyPaymentAdapter", () => {
  it("converts between Naira and integer kobo accurately", () => {
    expect(nairaToKobo(600000)).toBe(60_000_000n);
    expect(nairaToKobo(123.45)).toBe(12_345n);
    expect(nairaToKobo("50.10")).toBe(5_010n);
    expect(koboToNaira(60_000_000n)).toBe(600000);
  });

  it("sanitizes transfer references to Monnify-safe characters and length", () => {
    const ref = toMonnifyReference("AUTO:cmxzh6q2p004euxgs2m1hcxwi:ITEM:2:cmxzh6lr80046uxgsgqfdgywm");
    expect(ref).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(ref.length).toBeLessThanOrEqual(64);
    expect(toMonnifyReference("AUTO:abc:ITEM:1")).toBe("AUTO_abc_ITEM_1");
    expect(ref).toBe(
      toMonnifyReference("AUTO:cmxzh6q2p004euxgs2m1hcxwi:ITEM:2:cmxzh6lr80046uxgsgqfdgywm")
    );
  });

  it("normalizes Monnify disbursement statuses", () => {
    expect(normalizeMonnifyTransferStatus("SUCCESS")).toBe("SUCCESS");
    expect(normalizeMonnifyTransferStatus("FAILED")).toBe("FAILED");
    expect(normalizeMonnifyTransferStatus("REVERSED")).toBe("REVERSED");
    expect(normalizeMonnifyTransferStatus("PENDING_AUTHORIZATION")).toBe("PENDING");
  });

  it("verifies HMAC-SHA512 webhook signatures", () => {
    process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/paysplit";
    process.env.MONNIFY_WEBHOOK_SECRET = "monnify-test-secret";
    const adapter = new MonnifyPaymentAdapter();
    const rawBody = Buffer.from(JSON.stringify({ eventType: "SUCCESSFUL_TRANSACTION" }));
    const validSig = crypto
      .createHmac("sha512", "monnify-test-secret")
      .update(rawBody)
      .digest("hex");

    expect(adapter.verifyWebhookSignature(rawBody, validSig)).toBe(true);
    expect(adapter.verifyWebhookSignature(rawBody, "bad-signature")).toBe(false);
    expect(adapter.verifyWebhookSignature(rawBody, undefined)).toBe(false);
  });

  it("parses pay-in and disbursement webhook events", () => {
    const adapter = new MonnifyPaymentAdapter();

    const payIn = adapter.parseWebhookEvent({
      eventType: "SUCCESSFUL_TRANSACTION",
      eventData: {
        transactionReference: "MNFY|20261216|001",
        amountPaid: 600000,
        currency: "NGN",
        product: { type: "RESERVED_ACCOUNT", reference: "SAL-USER-1" },
      },
    });
    expect(payIn.type).toBe("PAY_IN_CONFIRMED");
    expect(payIn.accountReference).toBe("SAL-USER-1");
    expect(payIn.amountMinor).toBe(60_000_000n);

    const failed = adapter.parseWebhookEvent({
      eventType: "FAILED_DISBURSEMENT",
      eventData: {
        reference: "SPLIT-ITEM-1",
        amount: 100000,
        responseDescription: "Destination bank unavailable",
      },
    });
    expect(failed.type).toBe("TRANSFER_FAILED");
    expect(failed.providerReference).toBe("SPLIT-ITEM-1");
    expect(failed.failureReason).toBe("Destination bank unavailable");
  });
});
