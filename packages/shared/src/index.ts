export const SUPPORTED_CURRENCIES = ["NGN"] as const;
export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];

export const WALLET_CATEGORIES = [
  "SAVINGS",
  "EMERGENCY",
  "RENT",
  "BILLS",
  "EDUCATION",
  "TRAVEL",
  "INVESTMENT",
  "OTHER",
] as const;
export type WalletCategory = (typeof WALLET_CATEGORIES)[number];

export const BENEFICIARY_CATEGORIES = [
  "FAMILY",
  "PERSONAL",
  "RENT",
  "UTILITIES",
  "EDUCATION",
  "BILLS",
  "OTHER",
] as const;
export type BeneficiaryCategory = (typeof BENEFICIARY_CATEGORIES)[number];

export const KYC_STATUSES = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "PENDING_REVIEW",
  "ACTION_REQUIRED",
  "APPROVED",
  "REJECTED",
  "REVERIFICATION_REQUIRED",
] as const;
export type KycStatus = (typeof KYC_STATUSES)[number];

export const ALLOCATION_METHODS = ["FIXED", "PERCENTAGE"] as const;
export type AllocationMethod = (typeof ALLOCATION_METHODS)[number];

export const SPLIT_RULE_STATUSES = ["DRAFT", "ACTIVE", "PAUSED"] as const;
export type SplitRuleStatus = (typeof SPLIT_RULE_STATUSES)[number];

export const SPLIT_EXECUTION_STATUSES = [
  "PENDING",
  "SUCCESSFUL",
  "PARTIALLY_COMPLETED",
  "FAILED",
] as const;
export type SplitExecutionStatus = (typeof SPLIT_EXECUTION_STATUSES)[number];

export const ALLOCATION_ITEM_STATUSES = [
  "PENDING",
  "SUCCESS",
  "FAILED",
  "RETRYING",
  "SKIPPED_INSUFFICIENT_FUNDS",
] as const;
export type AllocationItemStatus = (typeof ALLOCATION_ITEM_STATUSES)[number];

export const TRANSACTION_TYPES = [
  "SALARY_IN",
  "WALLET_ALLOCATION",
  "BENEFICIARY_TRANSFER",
  "WALLET_TO_SALARY",
  "FEE",
  "REVERSAL",
  "REFUND",
] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export const TRANSACTION_STATUSES = [
  "PENDING",
  "SUCCESS",
  "FAILED",
  "RETRYING",
  "REVERSED",
] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

/**
 * Formats an integer minor-unit amount (e.g. kobo for NGN) for display.
 * Never performs floating-point arithmetic on balances.
 */
export function formatMinorUnits(
  amountMinor: number | bigint,
  currency: CurrencyCode = "NGN"
): string {
  const value = typeof amountMinor === "bigint" ? Number(amountMinor) : amountMinor;
  const major = value / 100;
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(major);
}
