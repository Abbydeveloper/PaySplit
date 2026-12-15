import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  APP_URL: z.string().url().default("http://localhost:5173"),
  API_URL: z.string().url().default("http://localhost:4000"),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

  JWT_ACCESS_SECRET: z.string().min(32).default("dev-access-secret-change-in-production-32"),
  JWT_REFRESH_SECRET: z.string().min(32).default("dev-refresh-secret-change-in-production-32"),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),
  PII_ENCRYPTION_KEY: z
    .string()
    .length(64)
    .default("0000000000000000000000000000000000000000000000000000000000000000"),
  COOKIE_DOMAIN: z.string().optional(),
  COOKIE_SECURE: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),

  PAYMENT_PROVIDER: z.enum(["monnify"]).default("monnify"),
  MONNIFY_BASE_URL: z.string().url().default("https://sandbox.monnify.com"),
  MONNIFY_API_KEY: z.string().default(""),
  MONNIFY_SECRET_KEY: z.string().default(""),
  MONNIFY_CONTRACT_CODE: z.string().default(""),
  MONNIFY_SOURCE_ACCOUNT_NUMBER: z.string().default(""),
  MONNIFY_WEBHOOK_SECRET: z.string().default(""),

  KYC_PROVIDER_NG: z.enum(["dojah"]).default("dojah"),
  DOJAH_BASE_URL: z.string().url().default("https://sandbox.dojah.io"),
  DOJAH_APP_ID: z.string().default(""),
  DOJAH_PRIVATE_KEY: z.string().default(""),
  DOJAH_PUBLIC_KEY: z.string().default(""),
  DOJAH_WIDGET_ID: z.string().default(""),
  DOJAH_WEBHOOK_SECRET: z.string().default(""),

  EMAIL_PROVIDER: z.enum(["console", "brevo", "resend"]).default("console"),
  EMAIL_FROM_NAME: z.string().default("PaySplit"),
  EMAIL_FROM_ADDRESS: z.string().email().default("no-reply@paysplit.local"),
  BREVO_API_KEY: z.string().default(""),
  RESEND_API_KEY: z.string().default(""),

  SCHEDULER_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),

  SENTRY_DSN: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

export function getEnv(): Env {
  if (!cachedEnv) {
    cachedEnv = envSchema.parse(process.env);
  }
  return cachedEnv;
}
