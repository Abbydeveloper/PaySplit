import crypto from "node:crypto";
import type { CurrencyCode, TransactionStatus } from "@paysplit/shared";
import { getEnv } from "../../config/env.js";
import { AppError } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import type {
  BankAccountResolution,
  BankInfo,
  CreateVirtualAccountInput,
  NormalizedPaymentWebhookEvent,
  PaymentProvider,
  TransferInput,
  TransferResult,
  VirtualAccountResult,
} from "../../ports/payment.port.js";

export function nairaToKobo(amountMajor: number | string | undefined): bigint {
  if (amountMajor === undefined || amountMajor === null) return 0n;
  const num = typeof amountMajor === "string" ? Number.parseFloat(amountMajor) : amountMajor;
  if (!Number.isFinite(num)) return 0n;
  return BigInt(Math.round(num * 100));
}

export function koboToNaira(amountMinor: bigint): number {
  return Number(amountMinor) / 100;
}

export function toMonnifyReference(idempotencyKey: string): string {
  const sanitized = idempotencyKey.replace(/[^A-Za-z0-9_-]/g, "_");
  if (sanitized.length <= 64) {
    return sanitized;
  }
  const hash = crypto.createHash("sha256").update(idempotencyKey).digest("hex").slice(0, 16);
  return `${sanitized.slice(0, 47)}_${hash}`;
}

export function normalizeMonnifyTransferStatus(rawStatus: string | undefined): TransactionStatus {
  const s = (rawStatus ?? "").trim().toUpperCase();
  switch (s) {
    case "SUCCESS":
    case "SUCCESSFUL":
    case "COMPLETED":
      return "SUCCESS";
    case "FAILED":
    case "DECLINED":
    case "EXPIRED":
      return "FAILED";
    case "REVERSED":
    case "REFUNDED":
      return "REVERSED";
    case "PENDING":
    case "PENDING_AUTHORIZATION":
    case "IN_PROGRESS":
    case "AWAITING_PROCESSING":
    default:
      return "PENDING";
  }
}

interface MonnifyEnvelope<T> {
  requestSuccessful?: boolean;
  responseMessage?: string;
  responseCode?: string;
  responseBody?: T;
}

interface MonnifyTokenCache {
  token: string;
  expiresAtMs: number;
}

interface BankCache {
  banks: BankInfo[];
  expiresAtMs: number;
}

/**
 * Monnify Sandbox & Production adapter implementing `PaymentProvider`.
 * Supports Nigerian Dedicated Reserved Accounts, bank list, account lookup,
 * single transfers (disbursements), status polling, and HMAC-SHA512 webhooks.
 */
export class MonnifyPaymentAdapter implements PaymentProvider {
  readonly name = "monnify";

  private tokenCache: MonnifyTokenCache | null = null;
  private bankCache: BankCache | null = null;

  private getConfig() {
    const env = getEnv();
    return {
      baseUrl: env.MONNIFY_BASE_URL.replace(/\/$/, ""),
      apiKey: env.MONNIFY_API_KEY,
      secretKey: env.MONNIFY_SECRET_KEY,
      contractCode: env.MONNIFY_CONTRACT_CODE,
      sourceAccountNumber: env.MONNIFY_SOURCE_ACCOUNT_NUMBER,
      webhookSecret: env.MONNIFY_WEBHOOK_SECRET || env.MONNIFY_SECRET_KEY,
    };
  }

  private assertConfigured() {
    const cfg = this.getConfig();
    if (!cfg.apiKey || !cfg.secretKey || !cfg.contractCode) {
      throw new AppError(
        503,
        "PAYMENT_SERVICE_UNAVAILABLE",
        "Payment service is temporarily unavailable. Please try again shortly.",
        undefined,
        "Monnify credentials (MONNIFY_API_KEY, MONNIFY_SECRET_KEY, MONNIFY_CONTRACT_CODE) are not configured."
      );
    }
    return cfg;
  }

  private async getAccessToken(): Promise<string> {
    if (this.tokenCache && Date.now() < this.tokenCache.expiresAtMs) {
      return this.tokenCache.token;
    }

    const cfg = this.assertConfigured();
    const basic = Buffer.from(`${cfg.apiKey}:${cfg.secretKey}`).toString("base64");

    const res = await fetch(`${cfg.baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/json",
      },
    });

    const data = (await res.json().catch(() => ({}))) as MonnifyEnvelope<{
      accessToken: string;
      expiresIn: number;
    }>;

    if (!res.ok || !data.requestSuccessful || !data.responseBody?.accessToken) {
      logger.error(
        { status: res.status, responseCode: data.responseCode, responseMessage: data.responseMessage },
        "Monnify authentication failed"
      );
      throw new AppError(
        502,
        "PAYMENT_SERVICE_UNAVAILABLE",
        "Payment service is temporarily unavailable. Please try again shortly.",
        undefined,
        data.responseMessage ?? `Monnify auth error (${res.status})`
      );
    }

    const ttlMs = Math.max((data.responseBody.expiresIn - 60) * 1000, 30_000);
    this.tokenCache = {
      token: data.responseBody.accessToken,
      expiresAtMs: Date.now() + ttlMs,
    };
    return this.tokenCache.token;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const cfg = this.assertConfigured();
    const token = await this.getAccessToken();

    const res = await fetch(`${cfg.baseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    });

    const data = (await res.json().catch(() => ({}))) as MonnifyEnvelope<T>;
    if (!res.ok || !data.requestSuccessful || !data.responseBody) {
      const safePath = path.split("?")[0] ?? path;
      logger.error(
        {
          provider: this.name,
          path: safePath,
          status: res.status,
          responseCode: data.responseCode,
          responseMessage: data.responseMessage,
        },
        "Monnify API request failed"
      );

      if (safePath.includes("/account/validate") && res.status >= 400 && res.status < 500) {
        throw new AppError(
          400,
          "BANK_ACCOUNT_INVALID",
          "We couldn't verify that bank account. Please check the bank and 10-digit account number.",
          undefined,
          data.responseMessage ?? `Monnify account validation failed (${res.status})`
        );
      }

      throw new AppError(
        502,
        "PAYMENT_SERVICE_UNAVAILABLE",
        "Payment service is temporarily unavailable. Please try again shortly.",
        undefined,
        data.responseMessage ?? `Monnify API error (${res.status}) on ${safePath}`
      );
    }

    return data.responseBody;
  }

  async createVirtualAccount(input: CreateVirtualAccountInput): Promise<VirtualAccountResult> {
    const cfg = this.assertConfigured();
    const body: Record<string, unknown> = {
      accountReference: input.accountReference,
      accountName: input.accountName,
      currencyCode: input.currency,
      contractCode: cfg.contractCode,
      customerEmail: input.customerEmail,
      customerName: input.customerName,
      getAllAvailableBanks: true,
    };
    if (input.bvn) body.bvn = input.bvn;
    if (input.nin) body.nin = input.nin;

    const response = await this.request<{
      accountReference: string;
      accountName: string;
      currencyCode?: string;
      accounts?: Array<{
        bankCode: string;
        bankName: string;
        accountNumber: string;
        accountName: string;
      }>;
    }>("/api/v2/bank-transfer/reserved-accounts", {
      method: "POST",
      body: JSON.stringify(body),
    });

    const primary = response.accounts?.[0];
    if (!primary) {
      throw new AppError(
        502,
        "VIRTUAL_ACCOUNT_PROVISION_FAILED",
        "We couldn't provision your salary account right now. Please try again shortly.",
        undefined,
        "Monnify did not return a bank account for the reserved account."
      );
    }

    return {
      provider: this.name,
      providerReference: response.accountReference,
      accountName: primary.accountName || response.accountName,
      accountNumber: primary.accountNumber,
      bankName: primary.bankName,
      bankCode: primary.bankCode,
      currency: (response.currencyCode as CurrencyCode | undefined) ?? input.currency,
    };
  }

  async listBanks(_countryCode: string): Promise<BankInfo[]> {
    if (this.bankCache && Date.now() < this.bankCache.expiresAtMs) {
      return this.bankCache.banks;
    }

    const response = await this.request<Array<{ name: string; code: string }>>("/api/v1/banks", {
      method: "GET",
    });

    const banks = response
      .filter((b) => b.name && b.code)
      .map((b) => ({ name: b.name, code: b.code }))
      .sort((a, b) => a.name.localeCompare(b.name));

    this.bankCache = {
      banks,
      expiresAtMs: Date.now() + 10 * 60 * 1000,
    };
    return banks;
  }

  async resolveBankAccount(accountNumber: string, bankCode: string): Promise<BankAccountResolution> {
    const query = new URLSearchParams({ accountNumber, bankCode }).toString();
    const response = await this.request<{
      accountNumber: string;
      accountName: string;
      bankCode: string;
    }>(`/api/v2/disbursements/account/validate?${query}`, { method: "GET" });

    return {
      accountNumber: response.accountNumber,
      accountName: response.accountName,
      bankCode: response.bankCode || bankCode,
    };
  }

  async initiateTransfer(input: TransferInput): Promise<TransferResult> {
    const cfg = this.assertConfigured();
    if (!cfg.sourceAccountNumber) {
      throw new AppError(
        503,
        "PAYMENT_SERVICE_UNAVAILABLE",
        "Payment service is temporarily unavailable. Please try again shortly.",
        undefined,
        "MONNIFY_SOURCE_ACCOUNT_NUMBER is required to initiate disbursements."
      );
    }

    const monnifyReference = toMonnifyReference(input.idempotencyKey);
    const response = await this.request<{
      reference?: string;
      status?: string;
      fee?: number;
    }>("/api/v2/disbursements/single", {
      method: "POST",
      body: JSON.stringify({
        amount: koboToNaira(input.amountMinor),
        reference: monnifyReference,
        narration: input.narration,
        destinationBankCode: input.destinationBankCode,
        destinationAccountNumber: input.destinationAccountNumber,
        destinationAccountName: input.destinationAccountName,
        currency: input.currency,
        sourceAccountNumber: cfg.sourceAccountNumber,
      }),
    });

    return {
      provider: this.name,
      providerReference: response.reference ?? monnifyReference,
      status: normalizeMonnifyTransferStatus(response.status),
      feeMinor: nairaToKobo(response.fee),
      raw: response,
    };
  }

  async getTransferStatus(providerReference: string): Promise<TransferResult> {
    const query = new URLSearchParams({ reference: providerReference }).toString();
    const response = await this.request<{
      reference?: string;
      status?: string;
      fee?: number;
    }>(`/api/v2/disbursements/single/summary?${query}`, { method: "GET" });

    return {
      provider: this.name,
      providerReference: response.reference ?? providerReference,
      status: normalizeMonnifyTransferStatus(response.status),
      feeMinor: nairaToKobo(response.fee),
      raw: response,
    };
  }

  verifyWebhookSignature(rawBody: Buffer, signatureHeader: string | undefined): boolean {
    const { webhookSecret } = this.getConfig();
    if (!webhookSecret || !signatureHeader) {
      return false;
    }

    const expected = crypto.createHmac("sha512", webhookSecret).update(rawBody).digest("hex");
    const provided = signatureHeader.trim().toLowerCase();

    const expectedBuf = Buffer.from(expected, "utf8");
    const providedBuf = Buffer.from(provided, "utf8");
    if (expectedBuf.length !== providedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(expectedBuf, providedBuf);
  }

  parseWebhookEvent(payload: unknown): NormalizedPaymentWebhookEvent {
    const root = (payload ?? {}) as Record<string, unknown>;
    const eventType = String(root.eventType ?? "").toUpperCase();
    const data = ((root.eventData ?? root) as Record<string, unknown>) ?? {};
    const product = (data.product as Record<string, unknown> | undefined) ?? {};

    const providerReference = String(
      data.transactionReference ?? data.reference ?? data.paymentReference ?? ""
    );
    const accountReference = product.reference ? String(product.reference) : undefined;
    const amountMinor = nairaToKobo(
      (data.amountPaid ?? data.amount) as number | string | undefined
    );
    const feeMinor = nairaToKobo(data.fee as number | string | undefined);
    const currency = (data.currency ?? "NGN") as CurrencyCode;
    const eventId = `${eventType || "MONNIFY"}:${providerReference || Date.now()}`;

    switch (eventType) {
      case "SUCCESSFUL_TRANSACTION":
        return {
          eventId,
          type: "PAY_IN_CONFIRMED",
          providerReference,
          accountReference,
          amountMinor,
          feeMinor,
          currency,
          raw: payload,
        };
      case "SUCCESSFUL_DISBURSEMENT":
        return {
          eventId,
          type: "TRANSFER_SUCCESS",
          providerReference,
          amountMinor,
          feeMinor,
          currency,
          raw: payload,
        };
      case "FAILED_DISBURSEMENT":
        return {
          eventId,
          type: "TRANSFER_FAILED",
          providerReference,
          amountMinor,
          feeMinor,
          currency,
          failureReason: String(data.responseDescription ?? data.status ?? "Disbursement failed"),
          raw: payload,
        };
      case "REVERSED_DISBURSEMENT":
        return {
          eventId,
          type: "TRANSFER_REVERSED",
          providerReference,
          amountMinor,
          feeMinor,
          currency,
          failureReason: String(data.responseDescription ?? "Disbursement reversed"),
          raw: payload,
        };
      default:
        return {
          eventId,
          type: "UNKNOWN",
          providerReference,
          raw: payload,
        };
    }
  }
}
