import type { KycStatus, TransactionStatus, TransactionType } from "@paysplit/shared";
import { apiDownload, apiFetch } from "./api";

export interface TransactionDto {
  id: string;
  reference: string;
  type: TransactionType;
  status: TransactionStatus;
  currency: "NGN";
  amountMinor: number;
  feeMinor: number;
  description: string;
  sourceLabel: string;
  destinationLabel: string;
  providerReference: string | null;
  failureReason: string | null;
  createdAt: string;
}

export interface TransactionDetailDto extends TransactionDto {
  entries: Array<{
    id: string;
    direction: "DEBIT" | "CREDIT";
    amountMinor: number;
    accountCode: string;
    accountName: string;
    accountType: string;
  }>;
}

export interface NotificationDto {
  id: string;
  type: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export interface AdminOverviewDto {
  totalUsers: number;
  kycApprovedUsers: number;
  activeSalaryAccounts: number;
  totalSplitExecutions: number;
  failedItems: number;
  totalSalaryVolumeMinor: number;
}

export interface AdminUserDto {
  id: string;
  role: "CUSTOMER" | "ADMIN";
  firstName: string;
  lastName: string;
  email: string;
  emailVerified: boolean;
  countryCode: string | null;
  kycStatus: KycStatus;
  createdAt: string;
  salaryAccount: {
    id: string;
    accountNumber: string;
    bankName: string;
    status: string;
    balanceMinor: number;
  } | null;
  counts: { wallets: number; beneficiaries: number; splitRules: number };
}

export interface AdminTransactionDto {
  id: string;
  reference: string;
  userEmail: string;
  userName: string;
  type: TransactionType;
  status: TransactionStatus;
  amountMinor: number;
  feeMinor: number;
  sourceLabel: string;
  destinationLabel: string;
  description: string;
  createdAt: string;
}

export interface AdminUserDetailDto {
  id: string;
  role: "CUSTOMER" | "ADMIN";
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  countryCode: string | null;
  kycStatus: KycStatus;
  emailVerified: boolean;
  createdAt: string;
  salaryAccount: {
    id: string;
    accountNumber: string;
    accountName: string;
    bankName: string;
    status: string;
    balanceMinor: number;
  } | null;
  wallets: Array<{
    id: string;
    name: string;
    category: string;
    targetAmountMinor: number | null;
    balanceMinor: number;
  }>;
  beneficiaries: Array<{
    id: string;
    name: string;
    bankName: string;
    accountNumber: string;
    category: string;
    isActive: boolean;
  }>;
  splitRules: Array<{
    id: string;
    name: string;
    destinationType: string;
    allocationType: string;
    allocationValue: number;
    priority: number;
    isActive: boolean;
  }>;
}

export interface AdminFailedPayoutDto {
  id: string;
  executionReference: string;
  userId: string;
  userEmail: string;
  userName: string;
  ruleName: string;
  destinationType: string;
  requestedAmountMinor: number;
  retryCount: number;
  failureReason: string;
  createdAt: string;
}

function toQueryString(params: Record<string, string | number | undefined>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export const activityApi = {
  listTransactions(params: {
    type?: string;
    status?: string;
    search?: string;
    limit?: number;
    offset?: number;
  } = {}) {
    return apiFetch<{
      total: number;
      limit: number;
      offset: number;
      transactions: TransactionDto[];
    }>(`/transactions${toQueryString(params)}`);
  },
  getTransaction(id: string) {
    return apiFetch<{ transaction: TransactionDetailDto }>(`/transactions/${id}`);
  },
  downloadReceiptPdf(id: string) {
    return apiDownload(`/transactions/${id}/receipt.pdf`, `paysplit-receipt-${id}.pdf`);
  },
  downloadStatementCsv(params: { type?: string; status?: string; search?: string } = {}) {
    return apiDownload(`/transactions/statement.csv${toQueryString(params)}`, "paysplit-statement.csv");
  },
  downloadStatementPdf(params: { type?: string; status?: string; search?: string } = {}) {
    return apiDownload(`/transactions/statement.pdf${toQueryString(params)}`, "paysplit-statement.pdf");
  },
  listNotifications() {
    return apiFetch<{ notifications: NotificationDto[]; unreadCount: number }>("/notifications");
  },
  markNotificationRead(id: string) {
    return apiFetch<{ ok: boolean }>(`/notifications/${id}/read`, { method: "PATCH" });
  },
  markAllNotificationsRead() {
    return apiFetch<{ ok: boolean }>("/notifications/read-all", { method: "POST" });
  },
  adminOverview() {
    return apiFetch<{ overview: AdminOverviewDto }>("/admin/overview");
  },
  adminUsers() {
    return apiFetch<{ users: AdminUserDto[] }>("/admin/users");
  },
  adminTransactions() {
    return apiFetch<{ transactions: AdminTransactionDto[] }>("/admin/transactions");
  },
  adminTestPayin(payload: { userId: string; amountMinor: number; triggerAutoSplit?: boolean }) {
    return apiFetch<{ deposit: { id: string; providerReference: string } }>("/admin/test-payin", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  adminUserDetail(userId: string) {
    return apiFetch<{ user: AdminUserDetailDto }>(`/admin/users/${userId}`);
  },
  adminFailedPayouts() {
    return apiFetch<{ failedPayouts: AdminFailedPayoutDto[] }>("/admin/failed-payouts");
  },
  adminRetryFailedPayout(itemId: string) {
    return apiFetch<{ item: { id: string; status: string; retryCount: number } }>(
      `/admin/failed-payouts/${itemId}/retry`,
      { method: "POST" }
    );
  },
  adminKycOverride(userId: string, status: KycStatus, reason?: string) {
    return apiFetch<{ user: { id: string; kycStatus: KycStatus } }>(
      `/admin/users/${userId}/kyc-override`,
      {
        method: "POST",
        body: JSON.stringify(reason ? { status, reason } : { status }),
      }
    );
  },
};
