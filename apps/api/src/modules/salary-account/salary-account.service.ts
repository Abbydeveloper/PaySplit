import { getPaymentProvider } from "../../adapters/payment/index.js";
import { recordAuditLog } from "../../lib/audit.js";
import { decryptPii } from "../../lib/crypto.js";
import { AppError } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { prisma } from "../../lib/prisma.js";
import { createUserLedgerAccount, getAccountBalance } from "../ledger/ledger.service.js";

interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

export async function getSalaryAccountForUser(userId: string) {
  const account = await prisma.salaryAccount.findUnique({
    where: { userId },
  });

  if (!account) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { kycStatus: true },
    });
    if (user?.kycStatus === "APPROVED") {
      return ensureSalaryAccountProvisioned(userId);
    }
    return null;
  }

  const balanceMinor = await getAccountBalance(account.ledgerAccountId);
  return {
    id: account.id,
    provider: account.provider,
    accountName: account.accountName,
    accountNumber: account.accountNumber,
    bankName: account.bankName,
    bankCode: account.bankCode,
    currency: account.currency,
    status: account.status,
    balanceMinor: Number(balanceMinor),
    createdAt: account.createdAt,
  };
}

export async function ensureSalaryAccountProvisioned(userId: string, meta: RequestMeta = {}) {
  try {
    return await provisionSalaryAccount(userId, meta);
  } catch (err) {
    logger.warn({ err, userId }, "Auto-provisioning salary account deferred");
    return null;
  }
}

export async function provisionSalaryAccount(userId: string, meta: RequestMeta) {
  const existing = await prisma.salaryAccount.findUnique({
    where: { userId },
  });

  if (existing && existing.status === "ACTIVE") {
    const balanceMinor = await getAccountBalance(existing.ledgerAccountId);
    return {
      id: existing.id,
      provider: existing.provider,
      accountName: existing.accountName,
      accountNumber: existing.accountNumber,
      bankName: existing.bankName,
      bankCode: existing.bankCode,
      currency: existing.currency,
      status: existing.status,
      balanceMinor: Number(balanceMinor),
      createdAt: existing.createdAt,
    };
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      kycStatus: true,
      kycRecords: {
        where: { status: "APPROVED" },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  if (!user) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found.");
  }

  if (user.kycStatus !== "APPROVED") {
    throw new AppError(
      403,
      "KYC_REQUIRED",
      "Complete and receive KYC approval before provisioning your dedicated salary account."
    );
  }

  const latestKyc = user.kycRecords[0];
  let bvn: string | undefined;
  let nin: string | undefined;
  if (latestKyc) {
    try {
      const decrypted = decryptPii(latestKyc.idNumberEncrypted);
      if (latestKyc.idType === "BVN") bvn = decrypted;
      if (latestKyc.idType === "NIN") nin = decrypted;
    } catch {
      // Ignore if decryption fails; provider will report if BVN/NIN is required
    }
  }

  const provider = getPaymentProvider();
  const fullName = `${user.firstName} ${user.lastName}`.trim();
  const accountReference = `PS-SAL-${user.id}`;

  const virtualAccount = await provider.createVirtualAccount({
    userId: user.id,
    accountReference,
    accountName: `PaySplit - ${fullName}`,
    customerEmail: user.email,
    customerName: fullName,
    currency: "NGN",
    bvn,
    nin,
  });

  const created = await prisma.$transaction(async (tx) => {
    const ledgerAccount = await createUserLedgerAccount(
      {
        code: `USR:${user.id}:SALARY`,
        name: `Salary Account - ${fullName}`,
        userId: user.id,
        currency: virtualAccount.currency,
      },
      tx
    );

    return tx.salaryAccount.upsert({
      where: { userId: user.id },
      update: {
        provider: virtualAccount.provider,
        providerReference: virtualAccount.providerReference,
        accountName: virtualAccount.accountName,
        accountNumber: virtualAccount.accountNumber,
        bankName: virtualAccount.bankName,
        bankCode: virtualAccount.bankCode,
        currency: virtualAccount.currency,
        status: "ACTIVE",
        ledgerAccountId: ledgerAccount.id,
      },
      create: {
        userId: user.id,
        provider: virtualAccount.provider,
        providerReference: virtualAccount.providerReference,
        accountName: virtualAccount.accountName,
        accountNumber: virtualAccount.accountNumber,
        bankName: virtualAccount.bankName,
        bankCode: virtualAccount.bankCode,
        currency: virtualAccount.currency,
        status: "ACTIVE",
        ledgerAccountId: ledgerAccount.id,
      },
    });
  });

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: "CUSTOMER",
    action: "SALARY_ACCOUNT_PROVISIONED",
    resourceType: "SalaryAccount",
    resourceId: created.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    metadata: { provider: created.provider, bankName: created.bankName },
  });

  const balanceMinor = await getAccountBalance(created.ledgerAccountId);
  return {
    id: created.id,
    provider: created.provider,
    accountName: created.accountName,
    accountNumber: created.accountNumber,
    bankName: created.bankName,
    bankCode: created.bankCode,
    currency: created.currency,
    status: created.status,
    balanceMinor: Number(balanceMinor),
    createdAt: created.createdAt,
  };
}
