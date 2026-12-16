import crypto from "node:crypto";
import { KYC_STATUSES } from "@paysplit/shared";
import { z } from "zod";
import { recordAuditLog } from "../../lib/audit.js";
import { AppError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { getAccountBalances, postSalaryDepositCredit } from "../ledger/ledger.service.js";
import { executeSplitForUser } from "../splits/splits.service.js";

interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

export const adminTestPayinSchema = z.object({
  userId: z.string().min(1),
  amountMinor: z.number().int().positive(),
  triggerAutoSplit: z.boolean().default(true),
  payCycleKey: z.string().trim().min(4).max(32).optional(),
});

export const adminKycOverrideSchema = z.object({
  status: z.enum(KYC_STATUSES),
  reason: z.string().trim().max(240).optional(),
});

export async function getAdminOverview() {
  const [
    totalUsers,
    kycApprovedUsers,
    activeSalaryAccounts,
    totalSplitExecutions,
    failedItems,
    depositSum,
  ] = await Promise.all([
    prisma.user.count({ where: { role: "CUSTOMER", deletedAt: null } }),
    prisma.user.count({ where: { role: "CUSTOMER", kycStatus: "APPROVED", deletedAt: null } }),
    prisma.salaryAccount.count({ where: { status: "ACTIVE" } }),
    prisma.splitExecution.count(),
    prisma.splitExecutionItem.count({ where: { status: "FAILED" } }),
    prisma.salaryDeposit.aggregate({
      where: { status: "CONFIRMED" },
      _sum: { amountMinor: true },
    }),
  ]);

  return {
    totalUsers,
    kycApprovedUsers,
    activeSalaryAccounts,
    totalSplitExecutions,
    failedItems,
    totalSalaryVolumeMinor: Number(depositSum._sum.amountMinor ?? 0n),
  };
}

export async function listAdminUsers() {
  const users = await prisma.user.findMany({
    where: { deletedAt: null },
    select: {
      id: true,
      role: true,
      firstName: true,
      lastName: true,
      email: true,
      emailVerifiedAt: true,
      countryCode: true,
      kycStatus: true,
      createdAt: true,
      salaryAccount: {
        select: {
          id: true,
          accountNumber: true,
          bankName: true,
          status: true,
          ledgerAccountId: true,
        },
      },
      _count: {
        select: { wallets: true, beneficiaries: true, splitRules: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const ledgerIds = users
    .map((u) => u.salaryAccount?.ledgerAccountId)
    .filter((id): id is string => Boolean(id));
  const balances = await getAccountBalances(ledgerIds);

  return users.map((u) => ({
    id: u.id,
    role: u.role,
    firstName: u.firstName,
    lastName: u.lastName,
    email: u.email,
    emailVerified: u.emailVerifiedAt !== null,
    countryCode: u.countryCode,
    kycStatus: u.kycStatus,
    createdAt: u.createdAt,
    salaryAccount: u.salaryAccount
      ? {
          id: u.salaryAccount.id,
          accountNumber: u.salaryAccount.accountNumber,
          bankName: u.salaryAccount.bankName,
          status: u.salaryAccount.status,
          balanceMinor: Number(balances.get(u.salaryAccount.ledgerAccountId) ?? 0n),
        }
      : null,
    counts: u._count,
  }));
}

export async function listAdminTransactions() {
  const txns = await prisma.ledgerTransaction.findMany({
    include: {
      user: { select: { firstName: true, lastName: true, email: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return txns.map((t) => ({
    id: t.id,
    reference: t.reference,
    userEmail: t.user?.email ?? "system",
    userName: t.user ? `${t.user.firstName} ${t.user.lastName}` : "System",
    type: t.type,
    status: t.status,
    amountMinor: Number(t.amountMinor),
    feeMinor: Number(t.feeMinor),
    sourceLabel: t.sourceLabel,
    destinationLabel: t.destinationLabel,
    description: t.description,
    createdAt: t.createdAt,
  }));
}

export async function initiateAdminTestPayin(
  adminUserId: string,
  input: z.infer<typeof adminTestPayinSchema>,
  meta: RequestMeta
) {
  const salaryAccount = await prisma.salaryAccount.findUnique({
    where: { userId: input.userId },
  });

  if (!salaryAccount || salaryAccount.status !== "ACTIVE") {
    throw new AppError(
      400,
      "SALARY_ACCOUNT_REQUIRED",
      "Target user does not have an active dedicated salary account."
    );
  }

  const now = new Date();
  const payCycleKey =
    input.payCycleKey ??
    `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const providerReference = `ADMIN-TEST-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  const deposit = await prisma.salaryDeposit.create({
    data: {
      userId: input.userId,
      salaryAccountId: salaryAccount.id,
      provider: "admin_sandbox",
      providerReference,
      amountMinor: BigInt(input.amountMinor),
      currency: salaryAccount.currency,
      status: "CONFIRMED",
      payCycleKey,
      isAdminTest: true,
      initiatedByAdminId: adminUserId,
      confirmedAt: now,
    },
  });

  const ledgerTxn = await postSalaryDepositCredit({
    reference: `DEP-${deposit.id}`,
    userId: input.userId,
    salaryLedgerAccountId: salaryAccount.ledgerAccountId,
    amountMinor: deposit.amountMinor,
    currency: deposit.currency,
    sourceLabel: "Admin Sandbox Salary Pay-in",
    destinationLabel: "Salary Account",
    providerReference,
    description: `Test salary pay-in (${payCycleKey})`,
  });

  await recordAuditLog({
    actorUserId: adminUserId,
    actorRole: "ADMIN",
    action: "ADMIN_PAYIN_INITIATED",
    resourceType: "SalaryDeposit",
    resourceId: deposit.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    metadata: {
      targetUserId: input.userId,
      amountMinor: input.amountMinor,
      triggerAutoSplit: input.triggerAutoSplit,
    },
  });

  let splitExecution = null;
  if (input.triggerAutoSplit) {
    try {
      splitExecution = await executeSplitForUser(input.userId, {
        triggerType: "AUTOMATIC",
        idempotencyKey: `AUTO:${deposit.id}`,
        salaryDepositId: deposit.id,
        salaryAmountMinor: deposit.amountMinor,
        payCycleKey,
        initiatedByAdminId: adminUserId,
        meta,
      });
    } catch {
      // User may have no active split rules yet; deposit still succeeds
    }
  }

  return {
    deposit: {
      id: deposit.id,
      providerReference: deposit.providerReference,
      amountMinor: Number(deposit.amountMinor),
      payCycleKey: deposit.payCycleKey,
      transactionId: ledgerTxn.id,
    },
    splitExecution,
  };
}

export async function overrideUserKycStatus(
  adminUserId: string,
  targetUserId: string,
  input: z.infer<typeof adminKycOverrideSchema>,
  meta: RequestMeta
) {
  const user = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!user) throw new AppError(404, "USER_NOT_FOUND", "User not found.");

  const updated = await prisma.user.update({
    where: { id: targetUserId },
    data: { kycStatus: input.status },
    select: { id: true, email: true, kycStatus: true },
  });

  await recordAuditLog({
    actorUserId: adminUserId,
    actorRole: "ADMIN",
    action: "ADMIN_KYC_STATUS_OVERRIDDEN",
    resourceType: "User",
    resourceId: targetUserId,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    metadata: { status: input.status, reason: input.reason },
  });

  return updated;
}
