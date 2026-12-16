import type { KycStatus } from "@paysplit/shared";
import { apiFetch } from "./api";

export interface KycRecordDto {
  id: string;
  provider: string;
  countryCode: string;
  idType: string;
  idNumberMasked: string;
  livenessStatus: "NOT_STARTED" | "PENDING" | "PASSED" | "FAILED";
  status: KycStatus;
  rejectionReason: string | null;
  submittedAt: string;
  reviewedAt: string | null;
}

export interface KycStatusResponse {
  kycStatus: KycStatus;
  countryCode: string | null;
  nextStep: string;
  latestRecord: KycRecordDto | null;
}

export const kycApi = {
  getStatus() {
    return apiFetch<KycStatusResponse>("/kyc/status");
  },

  submitIdentity(payload: {
    idType: "BVN" | "NIN" | "PASSPORT" | "NATIONAL_ID";
    idNumber: string;
    dateOfBirth?: string;
  }) {
    return apiFetch<{ kycStatus: KycStatus; nextStep: string; record: KycRecordDto }>(
      "/kyc/identity",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  },

  submitLiveness(payload: { kycRecordId: string; selfieBase64: string }) {
    return apiFetch<{ kycStatus: KycStatus; nextStep: string; record: KycRecordDto }>(
      "/kyc/liveness",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  },
};
