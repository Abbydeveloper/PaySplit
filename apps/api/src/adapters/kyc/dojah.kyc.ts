import crypto from "node:crypto";
import type { KycStatus } from "@paysplit/shared";
import { getEnv } from "../../config/env.js";
import { AppError } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import type {
  KycStartResult,
  KycStatusResult,
  NormalizedKycWebhookEvent,
  StartKycInput,
  SubmitLivenessInput,
  VerificationProvider,
} from "../../ports/verification.port.js";

export function normalizeDojahStatus(rawStatus: string | undefined): KycStatus {
  const normalized = (rawStatus ?? "").trim().toLowerCase();
  switch (normalized) {
    case "completed":
    case "approved":
    case "verified":
    case "success":
      return "APPROVED";
    case "rejected":
    case "failed":
    case "declined":
      return "REJECTED";
    case "pending":
    case "pending_review":
    case "in_review":
      return "PENDING_REVIEW";
    case "action_required":
    case "retry":
      return "ACTION_REQUIRED";
    default:
      return "IN_PROGRESS";
  }
}

export class DojahKycAdapter implements VerificationProvider {
  readonly name = "dojah";
  readonly supportedCountries = ["NG"] as const;

  private getHeaders() {
    const env = getEnv();
    if (!env.DOJAH_APP_ID || !env.DOJAH_PRIVATE_KEY) {
      throw new AppError(
        503,
        "KYC_SERVICE_UNAVAILABLE",
        "Identity verification service is temporarily unavailable. Please try again shortly.",
        undefined,
        "Dojah credentials (DOJAH_APP_ID / DOJAH_PRIVATE_KEY) are not configured."
      );
    }
    return {
      AppId: env.DOJAH_APP_ID,
      Authorization: env.DOJAH_PRIVATE_KEY,
      "Content-Type": "application/json",
    };
  }

  async startKyc(input: StartKycInput): Promise<KycStartResult> {
    const env = getEnv();
    const baseUrl = env.DOJAH_BASE_URL.replace(/\/$/, "");
    const endpoint =
      input.idType === "BVN"
        ? `${baseUrl}/api/v1/kyc/bvn/full?bvn=${encodeURIComponent(input.idNumber)}`
        : `${baseUrl}/api/v1/kyc/nin?nin=${encodeURIComponent(input.idNumber)}`;

    const res = await fetch(endpoint, {
      method: "GET",
      headers: this.getHeaders(),
    });

    if (!res.ok) {
      const errorText = await res.text();
      logger.error(
        { provider: this.name, idType: input.idType, status: res.status, detail: errorText.slice(0, 300) },
        "Dojah identity lookup failed"
      );

      if (res.status === 400 || res.status === 404) {
        throw new AppError(
          400,
          "IDENTITY_VERIFICATION_FAILED",
          `We couldn't verify your ${input.idType}. Please check the number and try again.`,
          undefined,
          errorText.slice(0, 300)
        );
      }

      throw new AppError(
        502,
        "KYC_SERVICE_UNAVAILABLE",
        "Identity verification service is temporarily unavailable. Please try again shortly.",
        undefined,
        `Dojah identity lookup failed (${res.status}): ${errorText.slice(0, 300)}`
      );
    }

    const body = (await res.json()) as {
      entity?: { first_name?: string; last_name?: string; reference_id?: string };
      error?: string;
    };

    if (!body.entity) {
      logger.warn(
        { provider: this.name, idType: input.idType, providerError: body.error },
        "Dojah returned empty entity for identity lookup"
      );
      throw new AppError(
        400,
        "IDENTITY_VERIFICATION_FAILED",
        "We couldn't verify the provided identity number. Please double-check and try again."
      );
    }

    const providerReference =
      body.entity.reference_id ?? `dojah-${input.idType.toLowerCase()}-${crypto.randomUUID()}`;

    return {
      provider: this.name,
      providerReference,
      status: "IN_PROGRESS",
      livenessRequired: true,
      metadata: {
        idType: input.idType,
        matchedFirstName: body.entity.first_name ?? null,
        matchedLastName: body.entity.last_name ?? null,
        widgetId: env.DOJAH_WIDGET_ID || null,
      },
    };
  }

  async submitLiveness(input: SubmitLivenessInput): Promise<KycStatusResult> {
    const env = getEnv();
    const baseUrl = env.DOJAH_BASE_URL.replace(/\/$/, "");
    const cleanedImage = input.selfieBase64.replace(/^data:image\/[a-zA-Z]+;base64,/, "");

    const res = await fetch(`${baseUrl}/api/v1/ml/liveness/`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify({ image: cleanedImage }),
    });

    if (!res.ok) {
      const errorText = await res.text();
      logger.error(
        { provider: this.name, status: res.status, detail: errorText.slice(0, 300) },
        "Dojah liveness check failed"
      );
      throw new AppError(
        502,
        "KYC_SERVICE_UNAVAILABLE",
        "Identity verification service is temporarily unavailable. Please try again shortly.",
        undefined,
        `Dojah liveness check failed (${res.status}): ${errorText.slice(0, 300)}`
      );
    }

    const body = (await res.json()) as {
      entity?: {
        liveness?: { liveness_check?: boolean; liveness_probability?: number };
      };
    };

    const livenessPassed = body.entity?.liveness?.liveness_check === true;

    return {
      provider: this.name,
      providerReference: input.providerReference,
      status: livenessPassed ? "APPROVED" : "ACTION_REQUIRED",
      livenessPassed,
      rejectionReason: livenessPassed
        ? undefined
        : "Liveness check did not pass. Please retry in a well-lit area.",
      raw: body,
    };
  }

  async getStatus(providerReference: string): Promise<KycStatusResult> {
    const env = getEnv();
    const baseUrl = env.DOJAH_BASE_URL.replace(/\/$/, "");
    const res = await fetch(
      `${baseUrl}/api/v1/kyc/verification?reference_id=${encodeURIComponent(providerReference)}`,
      {
        method: "GET",
        headers: this.getHeaders(),
      }
    );

    if (!res.ok) {
      logger.error({ provider: this.name, status: res.status }, "Dojah status lookup failed");
      throw new AppError(
        502,
        "KYC_SERVICE_UNAVAILABLE",
        "Identity verification service is temporarily unavailable. Please try again shortly.",
        undefined,
        `Dojah status lookup failed (${res.status})`
      );
    }

    const body = (await res.json()) as {
      entity?: { verification_status?: string; liveness_passed?: boolean; reason?: string };
    };

    const status = normalizeDojahStatus(body.entity?.verification_status);
    return {
      provider: this.name,
      providerReference,
      status,
      livenessPassed: body.entity?.liveness_passed === true || status === "APPROVED",
      rejectionReason: body.entity?.reason,
      raw: body,
    };
  }

  verifyWebhookSignature(rawBody: Buffer, signatureHeader: string | undefined): boolean {
    const secret = getEnv().DOJAH_WEBHOOK_SECRET || getEnv().DOJAH_PRIVATE_KEY;
    if (!secret || !signatureHeader) {
      return false;
    }

    const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
    const provided = signatureHeader.trim().toLowerCase();
    const expectedBuf = Buffer.from(expected, "utf8");
    const providedBuf = Buffer.from(provided, "utf8");
    if (expectedBuf.length !== providedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(expectedBuf, providedBuf);
  }

  parseWebhookEvent(payload: unknown): NormalizedKycWebhookEvent {
    const body = (payload ?? {}) as Record<string, unknown>;
    const referenceId = String(body.reference_id ?? body.verification_id ?? "");
    const status = normalizeDojahStatus(
      typeof body.verification_status === "string"
        ? body.verification_status
        : typeof body.status === "string"
          ? body.status
          : undefined
    );
    const eventId = String(
      body.event_id ?? `${this.name}:${referenceId}:${status}:${body.timestamp ?? "latest"}`
    );

    return {
      eventId,
      providerReference: referenceId,
      status,
      livenessPassed: status === "APPROVED",
      rejectionReason: typeof body.reason === "string" ? body.reason : undefined,
      raw: payload,
    };
  }
}
