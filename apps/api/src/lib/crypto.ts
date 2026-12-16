import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { getEnv } from "../config/env.js";

const BCRYPT_ROUNDS = 12;

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function generateRandomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}

export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function maskIdentifier(value: string, visibleLast = 4): string {
  const trimmed = value.trim();
  if (trimmed.length <= visibleLast) {
    return "*".repeat(trimmed.length);
  }
  return `${"*".repeat(trimmed.length - visibleLast)}${trimmed.slice(-visibleLast)}`;
}

export function encryptPii(plaintext: string): string {
  const keyHex = getEnv().PII_ENCRYPTION_KEY;
  const key = Buffer.from(keyHex, "hex");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptPii(ciphertext: string): string {
  const parts = ciphertext.split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted PII payload");
  }
  const [ivHex, tagHex, dataHex] = parts as [string, string, string];
  const key = Buffer.from(getEnv().PII_ENCRYPTION_KEY, "hex");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}
