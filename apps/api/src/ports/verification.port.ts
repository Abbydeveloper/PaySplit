import type { KycStatus } from "@paysplit/shared";

export interface StartKycInput {
  userId: string;
  countryCode: string;
  idType: "BVN" | "NIN" | "PASSPORT" | "NATIONAL_ID";
  idNumber: string;
  firstName: string;
  lastName: string;
  dateOfBirth?: string;
  phoneNumber?: string;
}

export interface KycStartResult {
  provider: string;
  providerReference: string;
  status: KycStatus;
  livenessRequired: boolean;
  livenessUrl?: string;
  metadata?: Record<string, unknown>;
}

export interface SubmitLivenessInput {
  providerReference: string;
  selfieBase64: string;
}

export interface KycStatusResult {
  provider: string;
  providerReference: string;
  status: KycStatus;
  livenessPassed: boolean;
  rejectionReason?: string;
  raw?: unknown;
}

export interface NormalizedKycWebhookEvent {
  eventId: string;
  providerReference: string;
  status: KycStatus;
  livenessPassed: boolean;
  rejectionReason?: string;
  raw: unknown;
}

/**
 * Provider-agnostic identity verification + liveness port.
 * A region router selects the appropriate adapter (e.g. Nigeria Dojah vs international).
 */
export interface VerificationProvider {
  readonly name: string;
  readonly supportedCountries: readonly string[];

  startKyc(input: StartKycInput): Promise<KycStartResult>;
  submitLiveness(input: SubmitLivenessInput): Promise<KycStatusResult>;
  getStatus(providerReference: string): Promise<KycStatusResult>;
  verifyWebhookSignature(rawBody: Buffer, signatureHeader: string | undefined): boolean;
  parseWebhookEvent(payload: unknown): NormalizedKycWebhookEvent;
}
