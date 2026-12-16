import { describe, expect, it } from "vitest";
import {
  decryptPii,
  encryptPii,
  hashPassword,
  maskIdentifier,
  sha256,
  verifyPassword,
} from "./crypto.js";

describe("crypto utilities", () => {
  it("hashes and verifies passwords with bcrypt", async () => {
    const hash = await hashPassword("SecretPass1");
    expect(hash).not.toBe("SecretPass1");
    expect(await verifyPassword("SecretPass1", hash)).toBe(true);
    expect(await verifyPassword("WrongPass1", hash)).toBe(false);
  });

  it("masks identifiers keeping last 4 characters visible", () => {
    expect(maskIdentifier("22345678901")).toBe("*******8901");
    expect(maskIdentifier("1234")).toBe("****");
  });

  it("produces deterministic sha256 digests", () => {
    expect(sha256("token-abc")).toBe(sha256("token-abc"));
    expect(sha256("token-abc")).not.toBe(sha256("token-xyz"));
  });

  it("encrypts and decrypts PII with AES-256-GCM", () => {
    process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/paysplit";
    const plaintext = "22345678901";
    const encrypted = encryptPii(plaintext);
    expect(encrypted).not.toContain(plaintext);
    expect(decryptPii(encrypted)).toBe(plaintext);
  });
});
