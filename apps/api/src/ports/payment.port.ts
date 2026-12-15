import type { CurrencyCode, TransactionStatus } from "@paysplit/shared";

export interface CreateVirtualAccountInput {
  userId: string;
  accountReference: string;
  accountName: string;
  customerEmail: string;
  customerName: string;
  currency: CurrencyCode;
  bvn?: string;
  nin?: string;
}

export interface VirtualAccountResult {
  provider: string;
  providerReference: string;
  accountName: string;
  accountNumber: string;
  bankName: string;
  bankCode: string;
  currency: CurrencyCode;
}

export interface BankInfo {
  name: string;
  code: string;
}

export interface BankAccountResolution {
  accountNumber: string;
  accountName: string;
  bankCode: string;
}

export interface TransferInput {
  idempotencyKey: string;
  amountMinor: bigint;
  currency: CurrencyCode;
  destinationBankCode: string;
  destinationAccountNumber: string;
  destinationAccountName: string;
  narration: string;
}

export interface TransferResult {
  provider: string;
  providerReference: string;
  status: TransactionStatus;
  feeMinor: bigint;
  raw?: unknown;
}

export interface NormalizedPaymentWebhookEvent {
  eventId: string;
  type: "PAY_IN_CONFIRMED" | "TRANSFER_SUCCESS" | "TRANSFER_FAILED" | "TRANSFER_REVERSED" | "UNKNOWN";
  providerReference: string;
  accountReference?: string;
  amountMinor?: bigint;
  feeMinor?: bigint;
  currency?: CurrencyCode;
  failureReason?: string;
  raw: unknown;
}

/**
 * Provider-agnostic payment rail port.
 * Core ledger, split engine, and scheduler depend only on this interface.
 */
export interface PaymentProvider {
  readonly name: string;

  createVirtualAccount(input: CreateVirtualAccountInput): Promise<VirtualAccountResult>;
  listBanks(countryCode: string): Promise<BankInfo[]>;
  resolveBankAccount(accountNumber: string, bankCode: string): Promise<BankAccountResolution>;
  initiateTransfer(input: TransferInput): Promise<TransferResult>;
  getTransferStatus(providerReference: string): Promise<TransferResult>;
  verifyWebhookSignature(rawBody: Buffer, signatureHeader: string | undefined): boolean;
  parseWebhookEvent(payload: unknown): NormalizedPaymentWebhookEvent;
}
