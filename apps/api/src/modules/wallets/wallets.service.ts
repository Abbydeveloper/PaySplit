import crypto from "node:crypto";
import { WALLET_CATEGORIES } from "@paysplit/shared";
import { z } from "zod";
import { recordAuditLog } from "../../lib/audit.js";
import { AppError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import {
  createUserLedgerAccount,
  getAccountBalance,
  getAccountBalances,
  postInternalMove,
} from "../ledger/ledger.service.js";

interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

export const createWalletSchema = z.object({
  name: z.string().trim().min(2).max(60),
  category: z.enum(WALLET_CATEGORIES),
  description: z.string().trim().max(240).optional(),
  targetAmountMinor: z.number().int().positive().optional().nullable(),
});

export const updateWalletSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  category: z.enum(WALLET_CATEGORIES).optional(),
  description: z.string().trim().max(240).optional().nullable(),
  targetAmountMinor: z.number().int().positive().optional().nullable(),
});

export const moveToSalarySchema = z.object({
  amountMinor: z.number().int().positive(),
  note: z.string().trim().max(160).optional(),
});

export async function listWalletsForUser(userId: string) {
  const [wallets, salaryAccount] = await Promise.all([
    prisma.wallet.findMany({
      where: { userId, isArchived: false },
      include: { splitRule: { select: { id: true, status: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.salaryAccount.findUnique({ where: { userId } }),
  ]);

  const ledgerIds = wallets.map((w) => w.ledgerAccountId);
  if (salaryAccount) ledgerIds.push(salaryAccount.ledgerAccountId);

  const balances = await getAccountBalances(ledgerIds);

  let totalWalletBalanceMinor = 0n;
  const items = wallets.map((w) => {
    const bal = balances.get(w.ledgerAccountId) ?? 0n;
    totalWalletBalanceMinor += bal;
    const target = w.targetAmountMinor ? Number(w.targetAmountMinor) : null;
    const progressPercent =
      target && target > 0 ? Math.min(100, Math.round((Number(bal) / target) * 100)) : null;

    return {
      id: w.id,
      name: w.name,
      category: w.category,
      description: w.description,
      currency: w.currency,
      balanceMinor: Number(bal),
      targetAmountMinor: target,
      progressPercent,
      hasSplitRule: Boolean(w.splitRule),
      splitRuleStatus: w.splitRule?.status ?? null,
      createdAt: w.createdAt,
    };
  });

  const salaryAccountBalanceMinor = salaryAccount
    ? Number(balances.get(salaryAccount.ledgerAccountId) ?? 0n)
    : 0;

  return {
    wallets: items,
    totalWalletBalanceMinor: Number(totalWalletBalanceMinor),
    salaryAccountBalanceMinor,
  };
}

export async function createWallet(
  userId: string,
  input: z.infer<typeof createWalletSchema>,
  meta: RequestMeta
) {
  const walletCodeSuffix = crypto.randomBytes(6).toString("hex");

  const created = await prisma.$transaction(async (tx) => {
    const ledgerAccount = await createUserLedgerAccount(
      {
        code: `USR:${userId}:WALLET:${walletCodeSuffix}`,
        name: `Wallet - ${input.name}`,
        userId,
        currency: "NGN",
      },
      tx
    );

    return tx.wallet.create({
      data: {
        userId,
        name: input.name,
        category: input.category,
        description: input.description,
        targetAmountMinor:
          input.targetAmountMinor !== undefined && input.targetAmountMinor !== null
            ? BigInt(input.targetAmountMinor)
            : null,
        ledgerAccountId: ledgerAccount.id,
      },
    });
  });

  await recordAuditLog({
    actorUserId: userId,
    actorRole: "CUSTOMER",
    action: "WALLET_CREATED",
    resourceType: "Wallet",
    resourceId: created.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    metadata: { name: created.name, category: created.category },
  });

  return {
    id: created.id,
    name: created.name,
    category: created.category,
    description: created.description,
    currency: created.currency,
    balanceMinor: 0,
    targetAmountMinor: created.targetAmountMinor ? Number(created.targetAmountMinor) : null,
    progressPercent: created.targetAmountMinor ? 0 : null,
    hasSplitRule: false,
    splitRuleStatus: null,
    createdAt: created.createdAt,
  };
}

export async function updateWallet(
  userId: string,
  walletId: string,
  input: z.infer<typeof updateWalletSchema>,
  meta: RequestMeta
) {
  const existing = await prisma.wallet.findFirst({
    where: { id: walletId, userId, isArchived: false },
  });
  if (!existing) {
    throw new AppError(404, "WALLET_NOT_FOUND", "Wallet not found.");
  }

  const updated = await prisma.wallet.update({
    where: { id: walletId },
    data: {
      name: input.name,
      category: input.category,
      description: input.description === null ? null : input.description,
      targetAmountMinor:
        input.targetAmountMinor === undefined
          ? undefined
          : input.targetAmountMinor === null
            ? null
            : BigInt(input.targetAmountMinor),
    },
  });

  await recordAuditLog({
    actorUserId: userId,
    actorRole: "CUSTOMER",
    action: "WALLET_UPDATED",
    resourceType: "Wallet",
    resourceId: updated.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  const bal = await getAccountBalance(updated.ledgerAccountId);
  const target = updated.targetAmountMinor ? Number(updated.targetAmountMinor) : null;
  return {
    id: updated.id,
    name: updated.name,
    category: updated.category,
    description: updated.description,
    currency: updated.currency,
    balanceMinor: Number(bal),
    targetAmountMinor: target,
    progressPercent: target && target > 0 ? Math.min(100, Math.round((Number(bal) / target) * 100)) : null,
  };
}

export async function archiveWallet(userId: string, walletId: string, meta: RequestMeta) {
  const wallet = await prisma.wallet.findFirst({
    where: { id: walletId, userId, isArchived: false },
    include: { splitRule: true },
  });
  if (!wallet) {
    throw new AppError(404, "WALLET_NOT_FOUND", "Wallet not found.");
  }

  const bal = await getAccountBalance(wallet.ledgerAccountId);
  if (bal > 0n) {
    throw new AppError(
      400,
      "WALLET_NON_ZERO_BALANCE",
      "Move all remaining funds back to your Salary Account before archiving this wallet."
    );
  }

  await prisma.$transaction(async (tx) => {
    if (wallet.splitRule) {
      await tx.splitRule.delete({ where: { id: wallet.splitRule.id } });
    }
    await tx.wallet.update({
      where: { id: wallet.id },
      data: { isArchived: true },
    });
  });

  await recordAuditLog({
    actorUserId: userId,
    actorRole: "CUSTOMER",
    action: "WALLET_ARCHIVED",
    resourceType: "Wallet",
    resourceId: wallet.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });
}

export async function moveWalletFundsToSalary(
  userId: string,
  walletId: string,
  input: z.infer<typeof moveToSalarySchema>,
  meta: RequestMeta
) {
  const [wallet, salaryAccount] = await Promise.all([
    prisma.wallet.findFirst({ where: { id: walletId, userId, isArchived: false } }),
    prisma.salaryAccount.findUnique({ where: { userId } }),
  ]);

  if (!wallet) {
    throw new AppError(404, "WALLET_NOT_FOUND", "Wallet not found.");
  }
  if (!salaryAccount || salaryAccount.status !== "ACTIVE") {
    throw new AppError(
      400,
      "SALARY_ACCOUNT_REQUIRED",
      "Provision an active Salary Account before moving funds from a wallet."
    );
  }

  const reference = `W2S-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const amountMinor = BigInt(input.amountMinor);

  const txn = await prisma.$transaction(async (tx) => {
    const posted = await postInternalMove(
      {
        reference,
        userId,
        type: "WALLET_TO_SALARY",
        fromLedgerAccountId: wallet.ledgerAccountId,
        toLedgerAccountId: salaryAccount.ledgerAccountId,
        amountMinor,
        currency: wallet.currency,
        sourceLabel: `${wallet.name} Wallet`,
        destinationLabel: "Salary Account",
        description: input.note || `Moved funds from ${wallet.name} to Salary Account`,
        walletId: wallet.id,
      },
      tx
    );

    await tx.notification.create({
      data: {
        userId,
        eventKey: `w2s:${posted.id}`,
        type: "WALLET_TO_SALARY",
        title: "Funds moved to Salary Account",
        body: `Moved NGN ${(input.amountMinor / 100).toLocaleString("en-NG", { minimumFractionDigits: 2 })} from ${wallet.name} to your Salary Account.`,
      },
    });

    return posted;
  });

  await recordAuditLog({
    actorUserId: userId,
    actorRole: "CUSTOMER",
    action: "WALLET_MOVED_TO_SALARY",
    resourceType: "LedgerTransaction",
    resourceId: txn.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    metadata: { walletId: wallet.id, amountMinor: input.amountMinor },
  });

  const [newWalletBal, newSalaryBal] = await Promise.all([
    getAccountBalance(wallet.ledgerAccountId),
    getAccountBalance(salaryAccount.ledgerAccountId),
  ]);

  return {
    transactionId: txn.id,
    reference: txn.reference,
    amountMinor: Number(txn.amountMinor),
    walletBalanceMinor: Number(newWalletBal),
    salaryAccountBalanceMinor: Number(newSalaryBal),
  };
}
