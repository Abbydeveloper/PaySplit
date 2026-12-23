import type { BeneficiaryCategory, WalletCategory } from "@paysplit/shared";
import { apiFetch } from "./api";

export interface SalaryAccountDto {
  id: string;
  provider: string;
  accountName: string;
  accountNumber: string;
  bankName: string;
  bankCode: string;
  currency: "NGN";
  status: "PENDING" | "ACTIVE" | "FAILED";
  balanceMinor: number;
  createdAt: string;
}

export interface WalletDto {
  id: string;
  name: string;
  category: WalletCategory;
  description: string | null;
  currency: "NGN";
  balanceMinor: number;
  targetAmountMinor: number | null;
  progressPercent: number | null;
  hasSplitRule: boolean;
  splitRuleStatus: string | null;
  createdAt: string;
}

export interface BeneficiaryDto {
  id: string;
  name: string;
  category: BeneficiaryCategory;
  bankName: string;
  bankCode: string;
  accountNumberMasked: string;
  accountName: string;
  narration: string | null;
  hasSplitRule: boolean;
  splitRuleStatus: string | null;
  createdAt: string;
}

export interface BankInfoDto {
  name: string;
  code: string;
}

export const accountsApi = {
  getSalaryAccount() {
    return apiFetch<{ salaryAccount: SalaryAccountDto | null }>("/salary-account");
  },
  provisionSalaryAccount() {
    return apiFetch<{ salaryAccount: SalaryAccountDto }>("/salary-account/provision", {
      method: "POST",
    });
  },
  listWallets() {
    return apiFetch<{
      wallets: WalletDto[];
      totalWalletBalanceMinor: number;
      salaryAccountBalanceMinor: number;
    }>("/wallets");
  },
  createWallet(payload: {
    name: string;
    category: WalletCategory;
    description?: string;
    targetAmountMinor?: number | null;
  }) {
    return apiFetch<{ wallet: WalletDto }>("/wallets", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateWallet(
    id: string,
    payload: {
      name?: string;
      category?: WalletCategory;
      description?: string | null;
      targetAmountMinor?: number | null;
    }
  ) {
    return apiFetch<{ wallet: WalletDto }>(`/wallets/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  archiveWallet(id: string) {
    return apiFetch<void>(`/wallets/${id}`, { method: "DELETE" });
  },
  moveWalletToSalary(id: string, payload: { amountMinor: number; note?: string }) {
    return apiFetch<{
      transactionId: string;
      reference: string;
      amountMinor: number;
      walletBalanceMinor: number;
      salaryAccountBalanceMinor: number;
    }>(`/wallets/${id}/move-to-salary`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  listBanks() {
    return apiFetch<{ banks: BankInfoDto[] }>("/beneficiaries/banks");
  },
  resolveBankAccount(payload: { accountNumber: string; bankCode: string }) {
    return apiFetch<{
      account: { accountNumber: string; accountName: string; bankCode: string };
    }>("/beneficiaries/resolve", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  listBeneficiaries() {
    return apiFetch<{ beneficiaries: BeneficiaryDto[] }>("/beneficiaries");
  },
  createBeneficiary(payload: {
    name: string;
    category: BeneficiaryCategory;
    bankName: string;
    bankCode: string;
    accountNumber: string;
    accountName: string;
    narration?: string;
  }) {
    return apiFetch<{ beneficiary: BeneficiaryDto }>("/beneficiaries", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateBeneficiary(
    id: string,
    payload: {
      name?: string;
      category?: BeneficiaryCategory;
      narration?: string | null;
    }
  ) {
    return apiFetch<{ beneficiary: BeneficiaryDto }>(`/beneficiaries/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  archiveBeneficiary(id: string) {
    return apiFetch<void>(`/beneficiaries/${id}`, { method: "DELETE" });
  },
};
