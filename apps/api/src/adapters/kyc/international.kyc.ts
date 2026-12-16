import crypto from "node:crypto";
import type {
  KycStartResult,
  KycStatusResult,
  NormalizedKycWebhookEvent,
  StartKycInput,
  SubmitLivenessInput,
  VerificationProvider,
} from "../../ports/verification.port.js";

/**
 * International KYC adapter placeholder behind VerificationProvider.
 * Demonstrates region routing; swap in Stripe Identity / Persona / Didit for international launch.
 */
export class InternationalKycAdapter implements VerificationProvider {
  readonly name = "international-review";
  readonly supportedCountries = ["GB", "US", "CA"] as const;

  async startKyc(input: StartKycInput): Promise<KycStartResult> {
    return {
      provider: this.name,
      providerReference: `intl-${input.countryCode.toLowerCase()}-${crypto.randomUUID()}`,
      status: "IN_PROGRESS",
      livenessRequired: true,
      metadata: {
        idType: input.idType,
        countryCode: input.countryCode,
        note: "International jurisdiction routed to global KYC adapter.",
      },
    };
  }

  async submitLiveness(input: SubmitLivenessInput): Promise<KycStatusResult> {
    return {
      provider: this.name,
      providerReference: input.providerReference,
      status: "PENDING_REVIEW",
      livenessPassed: false,
      rejectionReason: undefined,
    };
  }

  async getStatus(providerReference: string): Promise<KycStatusResult> {
    return {
      provider: this.name,
      providerReference,
      status: "PENDING_REVIEW",
      livenessPassed: false,
    };
  }

  verifyWebhookSignature(_rawBody: Buffer, _signatureHeader: string | undefined): boolean {
    return false;
  }

  parseWebhookEvent(payload: unknown): NormalizedKycWebhookEvent {
    const body = (payload ?? {}) as Record<string, unknown>;
    return {
      eventId: String(body.eventId ?? crypto.randomUUID()),
      providerReference: String(body.providerReference ?? ""),
      status: "PENDING_REVIEW",
      livenessPassed: false,
      raw: payload,
    };
  }
}
