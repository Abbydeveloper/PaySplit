import crypto from "node:crypto";
import {
  ALLOCATION_METHODS,
  SPLIT_RULE_STATUSES,
  formatMinorUnits,
} from "@paysplit/shared";
import type { SplitExecutionStatus, SplitTriggerType } from "@prisma/client";
import { z } from "zod";
import { getEmailProvider } from "../../adapters/email/index.js";
import { getPaymentProvider } from "../../adapters/payment/index.js";
import { recordAuditLog } from "../../lib/audit.js";
import { AppError } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { prisma } from "../../lib/prisma.js";
import {
  getAccountBalance,
  postBeneficiaryTransferDebit,
  postInternalMove,
  postReversalTransaction,
  postSalaryDepositCredit,
} from "../ledger/ledger.service.js";
import {
  MAX_PERCENTAGE_BPS,
  buildDeterministicSplitPlan,
  type SplitRuleCandidate,
} from "./split-calculator.js";

interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

export const createSplitRuleSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    destinationType: z.enum(["WALLET", "BENEFICIARY"]),
    walletId: z.string().min(1).optional(),
    beneficiaryId: z.string().min(1).optional(),
    allocationMethod: z.enum(ALLOCATION_METHODS),
    /** FIXED: minor units (kobo). PERCENTAGE: basis points (100 = 1%, 10000 = 100%). */
    allocationValue: z.number().int().positive(),
    priority: z.number().int().min(1).max(10),
    status: z.enum(SPLIT_RULE_STATUSES).default("ACTIVE"),
  })
  .superRefine((data, ctx) => {
    if (data.destinationType === "WALLET" && !data.walletId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["walletId"],
        message: "walletId is required when destinationType is WALLET",
      });
    }
    if (data.destinationType === "BENEFICIARY" && !data.beneficiaryId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["beneficiaryId"],
        message: "beneficiaryId is required when destinationType is BENEFICIARY",
      });
    }
    if (data.allocationMethod === "PERCENTAGE" && data.allocationValue > 10_000) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["allocationValue"],
        message: "Percentage allocation cannot exceed 100% (10000 basis points)",
      });
    }
  });

export const updateSplitRuleSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  allocationMethod: z.enum(ALLOCATION_METHODS).optional(),
  allocationValue: z.number().int().positive().optional(),
  priority: z.number().int().min(1).max(10).optional(),
  status: z.enum(SPLIT_RULE_STATUSES).optional(),
});

export const previewSplitSchema = z.object({
  salaryAmountMinor: z.number().int().positive(),
});

export const runManualSplitSchema = z.object({
  idempotencyKey: z.string().trim().min(4).max(120).optional(),
  amountMinor: z.number().int().positive().optional(),
});

async function assertPercentageBudgetValid(
  userId: string,
  candidateRule: {
    id?: string;
    allocationMethod: "FIXED" | "PERCENTAGE";
    allocationValue: bigint;
    status: "DRAFT" | "ACTIVE" | "PAUSED";
  }
) {
  if (candidateRule.status !== "ACTIVE" || candidateRule.allocationMethod !== "PERCENTAGE") {
    return;
  }

  const activePercentRules = await prisma.splitRule.findMany({
    where: {
      userId,
      status: "ACTIVE",
      allocationMethod: "PERCENTAGE",
      ...(candidateRule.id ? { id: { not: candidateRule.id } } : {}),
    },
    select: { allocationValue: true },
  });

  const existingSum = activePercentRules.reduce((acc, r) => acc + r.allocationValue, 0n);
  if (existingSum + candidateRule.allocationValue > MAX_PERCENTAGE_BPS) {
    throw new AppError(
      400,
      "PERCENTAGE_LIMIT_EXCEEDED",
      "Total active percentage rules cannot exceed 100%."
    );
  }
}

export async function listSplitRulesForUser(userId: string) {
  const rules = await prisma.splitRule.findMany({
    where: { userId },
    include: {
      wallet: { select: { id: true, name: true, category: true } },
      beneficiary: {
        select: { id: true, name: true, bankName: true, accountNumberMasked: true },
      },
    },
    orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
  });

  return rules.map((r) => ({
    id: r.id,
    name: r.name,
    destinationType: r.destinationType,
    walletId: r.walletId,
    beneficiaryId: r.beneficiaryId,
    destinationLabel:
      r.destinationType === "WALLET"
        ? (r.wallet?.name ?? "Wallet")
        : `${r.beneficiary?.name ?? "Beneficiary"} (${r.beneficiary?.bankName ?? ""})`,
    allocationMethod: r.allocationMethod,
    allocationValue: Number(r.allocationValue),
    priority: r.priority,
    status: r.status,
    createdAt: r.createdAt,
  }));
}

export async function createSplitRule(
  userId: string,
  input: z.infer<typeof createSplitRuleSchema>,
  meta: RequestMeta
) {
  if (input.destinationType === "WALLET") {
    const wallet = await prisma.wallet.findFirst({
      where: { id: input.walletId, userId, isArchived: false },
      include: { splitRule: true },
    });
    if (!wallet) throw new AppError(404, "WALLET_NOT_FOUND", "Wallet not found.");
    if (wallet.splitRule) {
      throw new AppError(
        409,
        "DUPLICATE_DESTINATION_RULE",
        "Each wallet can only have one split rule."
      );
    }
  } else {
    const beneficiary = await prisma.beneficiary.findFirst({
      where: { id: input.beneficiaryId, userId, isArchived: false },
      include: { splitRule: true },
    });
    if (!beneficiary) throw new AppError(404, "BENEFICIARY_NOT_FOUND", "Beneficiary not found.");
    if (beneficiary.splitRule) {
      throw new AppError(
        409,
        "DUPLICATE_DESTINATION_RULE",
        "Each beneficiary can only have one split rule."
      );
    }
  }

  await assertPercentageBudgetValid(userId, {
    allocationMethod: input.allocationMethod,
    allocationValue: BigInt(input.allocationValue),
    status: input.status,
  });

  const created = await prisma.splitRule.create({
    data: {
      userId,
      name: input.name,
      destinationType: input.destinationType,
      walletId: input.destinationType === "WALLET" ? input.walletId : null,
      beneficiaryId: input.destinationType === "BENEFICIARY" ? input.beneficiaryId : null,
      allocationMethod: input.allocationMethod,
      allocationValue: BigInt(input.allocationValue),
      priority: input.priority,
      status: input.status,
    },
  });

  await recordAuditLog({
    actorUserId: userId,
    actorRole: "CUSTOMER",
    action: "SPLIT_RULE_CREATED",
    resourceType: "SplitRule",
    resourceId: created.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    metadata: {
      destinationType: created.destinationType,
      allocationMethod: created.allocationMethod,
      priority: created.priority,
    },
  });

  return {
    id: created.id,
    name: created.name,
    destinationType: created.destinationType,
    walletId: created.walletId,
    beneficiaryId: created.beneficiaryId,
    allocationMethod: created.allocationMethod,
    allocationValue: Number(created.allocationValue),
    priority: created.priority,
    status: created.status,
    createdAt: created.createdAt,
  };
}

export async function updateSplitRule(
  userId: string,
  ruleId: string,
  input: z.infer<typeof updateSplitRuleSchema>,
  meta: RequestMeta
) {
  const existing = await prisma.splitRule.findFirst({
    where: { id: ruleId, userId },
  });
  if (!existing) {
    throw new AppError(404, "SPLIT_RULE_NOT_FOUND", "Split rule not found.");
  }

  const nextMethod = input.allocationMethod ?? existing.allocationMethod;
  const nextValue =
    input.allocationValue !== undefined ? BigInt(input.allocationValue) : existing.allocationValue;
  const nextStatus = input.status ?? existing.status;

  if (nextMethod === "PERCENTAGE" && nextValue > MAX_PERCENTAGE_BPS) {
    throw new AppError(400, "INVALID_PERCENTAGE", "Percentage cannot exceed 100%.");
  }

  await assertPercentageBudgetValid(userId, {
    id: existing.id,
    allocationMethod: nextMethod,
    allocationValue: nextValue,
    status: nextStatus,
  });

  const updated = await prisma.splitRule.update({
    where: { id: ruleId },
    data: {
      name: input.name,
      allocationMethod: nextMethod,
      allocationValue: nextValue,
      priority: input.priority,
      status: nextStatus,
    },
  });

  await recordAuditLog({
    actorUserId: userId,
    actorRole: "CUSTOMER",
    action: "SPLIT_RULE_UPDATED",
    resourceType: "SplitRule",
    resourceId: updated.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return {
    id: updated.id,
    name: updated.name,
    destinationType: updated.destinationType,
    allocationMethod: updated.allocationMethod,
    allocationValue: Number(updated.allocationValue),
    priority: updated.priority,
    status: updated.status,
  };
}

export async function deleteSplitRule(userId: string, ruleId: string, meta: RequestMeta) {
  const existing = await prisma.splitRule.findFirst({ where: { id: ruleId, userId } });
  if (!existing) {
    throw new AppError(404, "SPLIT_RULE_NOT_FOUND", "Split rule not found.");
  }

  await prisma.splitRule.delete({ where: { id: ruleId } });

  await recordAuditLog({
    actorUserId: userId,
    actorRole: "CUSTOMER",
    action: "SPLIT_RULE_DELETED",
    resourceType: "SplitRule",
    resourceId: ruleId,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });
}

async function loadActiveRuleCandidates(userId: string): Promise<SplitRuleCandidate[]> {
  const rules = await prisma.splitRule.findMany({
    where: { userId, status: "ACTIVE" },
    include: {
      wallet: { select: { id: true, name: true, isArchived: true } },
      beneficiary: {
        select: { id: true, name: true, bankName: true, isArchived: true },
      },
    },
    orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
  });

  return rules
    .filter((r) =>
      r.destinationType === "WALLET"
        ? r.wallet && !r.wallet.isArchived
        : r.beneficiary && !r.beneficiary.isArchived
    )
    .map((r) => ({
      id: r.id,
      name: r.name,
      destinationType: r.destinationType,
      walletId: r.walletId,
      beneficiaryId: r.beneficiaryId,
      destinationLabel:
        r.destinationType === "WALLET"
          ? r.wallet!.name
          : `${r.beneficiary!.name} (${r.beneficiary!.bankName})`,
      allocationMethod: r.allocationMethod,
      allocationValue: r.allocationValue,
      priority: r.priority,
      createdAt: r.createdAt,
    }));
}

export async function previewSplitForUser(userId: string, salaryAmountMinor: number) {
  const candidates = await loadActiveRuleCandidates(userId);
  const plan = buildDeterministicSplitPlan(BigInt(salaryAmountMinor), candidates);

  return {
    salaryAmountMinor: Number(plan.salaryAmountMinor),
    totalAllocatedWalletsMinor: Number(plan.totalAllocatedWalletsMinor),
    totalAllocatedBeneficiariesMinor: Number(plan.totalAllocatedBeneficiariesMinor),
    remainingSalaryMinor: Number(plan.remainingSalaryMinor),
    items: plan.items.map((item) => ({
      ruleId: item.rule.id,
      ruleName: item.rule.name,
      destinationType: item.rule.destinationType,
      destinationLabel: item.rule.destinationLabel,
      priority: item.rule.priority,
      allocationMethod: item.rule.allocationMethod,
      allocationValue: Number(item.rule.allocationValue),
      requestedAmountMinor: Number(item.requestedAmountMinor),
      allocatedAmountMinor: Number(item.allocatedAmountMinor),
      availableBeforeMinor: Number(item.availableBeforeMinor),
      skipped: item.skipped,
      skipReason: item.skipReason ?? null,
    })),
  };
}

function summarizeExecutionStatus(
  statuses: Array<"PENDING" | "SUCCESS" | "FAILED" | "RETRYING" | "SKIPPED_INSUFFICIENT_FUNDS">
): SplitExecutionStatus {
  if (statuses.length === 0) return "SUCCESSFUL";
  if (statuses.some((s) => s === "PENDING" || s === "RETRYING")) return "PENDING";
  const successes = statuses.filter((s) => s === "SUCCESS").length;
  const failures = statuses.filter((s) => s === "FAILED").length;
  const skipped = statuses.filter((s) => s === "SKIPPED_INSUFFICIENT_FUNDS").length;
  if (failures > 0 && successes === 0) return "FAILED";
  if (failures > 0 || skipped > 0) return "PARTIALLY_COMPLETED";
  return "SUCCESSFUL";
}

export async function executeSplitForUser(
  userId: string,
  options: {
    triggerType: SplitTriggerType;
    idempotencyKey: string;
    salaryDepositId?: string;
    salaryAmountMinor?: bigint;
    payCycleKey?: string;
    initiatedByAdminId?: string;
    meta?: RequestMeta;
  }
) {
  // Idempotency check: never double-run the same execution key
  const existing = await prisma.splitExecution.findUnique({
    where: { idempotencyKey: options.idempotencyKey },
    include: { items: true },
  });
  if (existing) {
    return formatExecution(existing);
  }

  const [user, salaryAccount, candidates] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, firstName: true, kycStatus: true },
    }),
    prisma.salaryAccount.findUnique({ where: { userId } }),
    loadActiveRuleCandidates(userId),
  ]);

  if (!user) throw new AppError(404, "USER_NOT_FOUND", "User not found.");
  if (user.kycStatus !== "APPROVED") {
    throw new AppError(403, "KYC_REQUIRED", "KYC approval is required to run splits.");
  }
  if (!salaryAccount || salaryAccount.status !== "ACTIVE") {
    throw new AppError(
      400,
      "SALARY_ACCOUNT_REQUIRED",
      "Provision your dedicated salary account before running a split."
    );
  }
  if (candidates.length === 0) {
    throw new AppError(400, "NO_ACTIVE_SPLIT_RULES", "Create at least one active split rule first.");
  }

  const currentBalance = await getAccountBalance(salaryAccount.ledgerAccountId);
  const salaryAmountMinor = options.salaryAmountMinor ?? currentBalance;

  if (salaryAmountMinor <= 0n || currentBalance < salaryAmountMinor) {
    throw new AppError(
      400,
      "INSUFFICIENT_FUNDS",
      "Insufficient balance in your Salary Account to execute this split."
    );
  }

  const plan = buildDeterministicSplitPlan(salaryAmountMinor, candidates);
  const executionRef = `SPL-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  // Create SplitExecution + items atomically
  const execution = await prisma.splitExecution.create({
    data: {
      userId,
      salaryDepositId: options.salaryDepositId,
      reference: executionRef,
      triggerType: options.triggerType,
      payCycleKey: options.payCycleKey,
      idempotencyKey: options.idempotencyKey,
      salaryAmountMinor,
      remainingSalaryMinor: plan.remainingSalaryMinor,
      status: "PENDING",
      initiatedByAdminId: options.initiatedByAdminId,
      items: {
        create: plan.items.map((item, idx) => ({
          splitRuleId: item.rule.id,
          ruleNameSnapshot: item.rule.name,
          destinationType: item.rule.destinationType,
          walletId: item.rule.walletId,
          beneficiaryId: item.rule.beneficiaryId,
          destinationLabelSnapshot: item.rule.destinationLabel,
          allocationMethodSnapshot: item.rule.allocationMethod,
          allocationValueSnapshot: item.rule.allocationValue,
          prioritySnapshot: item.rule.priority,
          requestedAmountMinor: item.requestedAmountMinor,
          allocatedAmountMinor: item.skipped ? 0n : item.allocatedAmountMinor,
          availableBeforeMinor: item.availableBeforeMinor,
          status: item.skipped ? "SKIPPED_INSUFFICIENT_FUNDS" : "PENDING",
          skipOrFailureReason: item.skipReason,
          idempotencyKey: `${options.idempotencyKey}:ITEM:${idx}:${item.rule.id}`,
        })),
      },
    },
    include: { items: true },
  });

  // Execute each non-skipped item
  const provider = getPaymentProvider();
  let actualWalletsMinor = 0n;
  let actualBeneficiariesMinor = 0n;

  for (const item of execution.items) {
    if (item.status === "SKIPPED_INSUFFICIENT_FUNDS") continue;

    if (item.destinationType === "WALLET" && item.walletId) {
      try {
        const wallet = await prisma.wallet.findUnique({ where: { id: item.walletId } });
        if (!wallet) throw new Error("Wallet not found");

        const txn = await postInternalMove({
          reference: `ALLOC-${item.id}`,
          userId,
          type: "WALLET_ALLOCATION",
          fromLedgerAccountId: salaryAccount.ledgerAccountId,
          toLedgerAccountId: wallet.ledgerAccountId,
          amountMinor: item.allocatedAmountMinor,
          currency: salaryAccount.currency,
          sourceLabel: "Salary Account",
          destinationLabel: `${wallet.name} Wallet`,
          description: `Split allocation: ${item.ruleNameSnapshot}`,
          walletId: wallet.id,
          splitExecutionId: execution.id,
        });

        await prisma.splitExecutionItem.update({
          where: { id: item.id },
          data: { status: "SUCCESS", transactionId: txn.id },
        });
        actualWalletsMinor += item.allocatedAmountMinor;
      } catch (err) {
        await prisma.splitExecutionItem.update({
          where: { id: item.id },
          data: {
            status: "FAILED",
            allocatedAmountMinor: 0n,
            skipOrFailureReason: err instanceof Error ? err.message : "Wallet allocation failed",
          },
        });
      }
    } else if (item.destinationType === "BENEFICIARY" && item.beneficiaryId) {
      const beneficiary = await prisma.beneficiary.findUnique({ where: { id: item.beneficiaryId } });
      if (!beneficiary) {
        await prisma.splitExecutionItem.update({
          where: { id: item.id },
          data: { status: "FAILED", allocatedAmountMinor: 0n, skipOrFailureReason: "Beneficiary not found" },
        });
        continue;
      }

      let ledgerTxnId: string | null = null;
      try {
        const txn = await postBeneficiaryTransferDebit({
          reference: `PAYOUT-${item.id}`,
          userId,
          salaryLedgerAccountId: salaryAccount.ledgerAccountId,
          amountMinor: item.allocatedAmountMinor,
          currency: salaryAccount.currency,
          sourceLabel: "Salary Account",
          destinationLabel: `${beneficiary.name} (${beneficiary.bankName})`,
          description: beneficiary.narration || `PaySplit transfer: ${item.ruleNameSnapshot}`,
          beneficiaryId: beneficiary.id,
          splitExecutionId: execution.id,
          status: "PENDING",
        });
        ledgerTxnId = txn.id;

        const transfer = await provider.initiateTransfer({
          idempotencyKey: item.idempotencyKey,
          amountMinor: item.allocatedAmountMinor,
          currency: "NGN",
          destinationBankCode: beneficiary.bankCode,
          destinationAccountNumber: beneficiary.accountNumber,
          destinationAccountName: beneficiary.accountName,
          narration: beneficiary.narration || `PaySplit ${item.ruleNameSnapshot}`,
        });

        await prisma.ledgerTransaction.update({
          where: { id: txn.id },
          data: {
            providerReference: transfer.providerReference,
            status: transfer.status,
            feeMinor: transfer.feeMinor,
          },
        });

        if (transfer.status === "FAILED" || transfer.status === "REVERSED") {
          await postReversalTransaction(txn.id, "Provider rejected transfer");
          await prisma.splitExecutionItem.update({
            where: { id: item.id },
            data: {
              status: "FAILED",
              transactionId: txn.id,
              providerTransferRef: transfer.providerReference,
              skipOrFailureReason: "Transfer rejected by payment provider",
            },
          });
        } else {
          await prisma.splitExecutionItem.update({
            where: { id: item.id },
            data: {
              status: transfer.status === "SUCCESS" ? "SUCCESS" : "PENDING",
              transactionId: txn.id,
              providerTransferRef: transfer.providerReference,
            },
          });
          actualBeneficiariesMinor += item.allocatedAmountMinor;
        }
      } catch (err) {
        const reason = err instanceof Error ? err.message : "Beneficiary transfer failed";
        if (ledgerTxnId) {
          await postReversalTransaction(ledgerTxnId, reason).catch((e) =>
            logger.error({ err: e, ledgerTxnId }, "Failed to reverse ledger debit")
          );
        }
        await prisma.splitExecutionItem.update({
          where: { id: item.id },
          data: {
            status: "FAILED",
            transactionId: ledgerTxnId,
            skipOrFailureReason: reason,
          },
        });
      }
    }
  }

  const refreshedItems = await prisma.splitExecutionItem.findMany({
    where: { splitExecutionId: execution.id },
  });
  const finalStatus = summarizeExecutionStatus(refreshedItems.map((i) => i.status));
  const finalRemaining = await getAccountBalance(salaryAccount.ledgerAccountId);

  const finalized = await prisma.splitExecution.update({
    where: { id: execution.id },
    data: {
      totalAllocatedWalletsMinor: actualWalletsMinor,
      totalTransferredBeneficiariesMinor: actualBeneficiariesMinor,
      remainingSalaryMinor: finalRemaining,
      status: finalStatus,
      completedAt: finalStatus !== "PENDING" ? new Date() : null,
    },
    include: { items: true },
  });

  await recordAuditLog({
    actorUserId: options.initiatedByAdminId ?? userId,
    actorRole: options.initiatedByAdminId ? "ADMIN" : "CUSTOMER",
    action: "SPLIT_EXECUTED",
    resourceType: "SplitExecution",
    resourceId: finalized.id,
    ipAddress: options.meta?.ipAddress,
    userAgent: options.meta?.userAgent,
    metadata: {
      triggerType: options.triggerType,
      status: finalized.status,
      salaryAmountMinor: Number(salaryAmountMinor),
    },
  });

  await prisma.notification.upsert({
    where: { eventKey: `split:${finalized.id}` },
    update: {},
    create: {
      userId,
      eventKey: `split:${finalized.id}`,
      type: "SPLIT_EXECUTED",
      title: `Salary split ${finalized.status.toLowerCase().replace(/_/g, " ")}`,
      body: `Processed ${formatMinorUnits(salaryAmountMinor)}: ${formatMinorUnits(actualWalletsMinor)} to wallets, ${formatMinorUnits(actualBeneficiariesMinor)} to beneficiaries.`,
    },
  });

  getEmailProvider()
    .send({
      to: user.email,
      subject: `PaySplit Summary (${finalized.reference})`,
      html: `<p>Hi ${user.firstName},</p><p>Your ${options.triggerType.toLowerCase()} salary split (${finalized.reference}) finished with status <strong>${finalized.status}</strong>.</p><p>Wallets: ${formatMinorUnits(actualWalletsMinor)} | Beneficiaries: ${formatMinorUnits(actualBeneficiariesMinor)} | Salary Balance: ${formatMinorUnits(finalRemaining)}</p>`,
      text: `Your salary split (${finalized.reference}) status: ${finalized.status}.`,
    })
    .catch((err) => logger.error({ err }, "Failed to send split summary email"));

  return formatExecution(finalized);
}

export async function retryFailedSplitItem(userId: string, itemId: string, meta: RequestMeta) {
  const item = await prisma.splitExecutionItem.findUnique({
    where: { id: itemId },
    include: { splitExecution: true },
  });

  if (!item || item.splitExecution.userId !== userId) {
    throw new AppError(404, "SPLIT_ITEM_NOT_FOUND", "Split execution item not found.");
  }
  if (item.status !== "FAILED") {
    throw new AppError(
      400,
      "ITEM_NOT_RETRYABLE",
      "Only failed transfer items can be retried; succeeded items are never paid twice."
    );
  }
  if (item.destinationType !== "BENEFICIARY" || !item.beneficiaryId) {
    throw new AppError(400, "ITEM_NOT_RETRYABLE", "Only beneficiary transfers support retry.");
  }

  const [salaryAccount, beneficiary] = await Promise.all([
    prisma.salaryAccount.findUnique({ where: { userId } }),
    prisma.beneficiary.findUnique({ where: { id: item.beneficiaryId } }),
  ]);

  if (!salaryAccount || !beneficiary) {
    throw new AppError(400, "MISSING_ACCOUNTS", "Salary account or beneficiary is missing.");
  }

  const nextRetry = item.retryCount + 1;
  const retryIdempotencyKey = `${item.idempotencyKey}:RETRY:${nextRetry}`;
  const provider = getPaymentProvider();

  const txn = await postBeneficiaryTransferDebit({
    reference: `PAYOUT-${item.id}-R${nextRetry}`,
    userId,
    salaryLedgerAccountId: salaryAccount.ledgerAccountId,
    amountMinor: item.requestedAmountMinor,
    currency: salaryAccount.currency,
    sourceLabel: "Salary Account",
    destinationLabel: `${beneficiary.name} (${beneficiary.bankName})`,
    description: `Retry #${nextRetry}: ${item.ruleNameSnapshot}`,
    beneficiaryId: beneficiary.id,
    splitExecutionId: item.splitExecutionId,
    status: "PENDING",
  });

  try {
    const transfer = await provider.initiateTransfer({
      idempotencyKey: retryIdempotencyKey,
      amountMinor: item.requestedAmountMinor,
      currency: "NGN",
      destinationBankCode: beneficiary.bankCode,
      destinationAccountNumber: beneficiary.accountNumber,
      destinationAccountName: beneficiary.accountName,
      narration: beneficiary.narration || `PaySplit Retry ${item.ruleNameSnapshot}`,
    });

    await prisma.ledgerTransaction.update({
      where: { id: txn.id },
      data: {
        providerReference: transfer.providerReference,
        status: transfer.status,
        feeMinor: transfer.feeMinor,
      },
    });

    const updatedItem = await prisma.splitExecutionItem.update({
      where: { id: item.id },
      data: {
        status: transfer.status === "SUCCESS" ? "SUCCESS" : "PENDING",
        retryCount: nextRetry,
        transactionId: txn.id,
        providerTransferRef: transfer.providerReference,
        skipOrFailureReason: null,
      },
    });

    await recordAuditLog({
      actorUserId: userId,
      actorRole: "CUSTOMER",
      action: "SPLIT_ITEM_RETRIED",
      resourceType: "SplitExecutionItem",
      resourceId: item.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { retryCount: nextRetry, status: updatedItem.status },
    });

    return {
      id: updatedItem.id,
      status: updatedItem.status,
      retryCount: updatedItem.retryCount,
      providerTransferRef: updatedItem.providerTransferRef,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : "Retry failed";
    await postReversalTransaction(txn.id, reason).catch(() => {});
    await prisma.splitExecutionItem.update({
      where: { id: item.id },
      data: { retryCount: nextRetry, skipOrFailureReason: reason },
    });
    throw err;
  }
}

export async function listSplitExecutionsForUser(userId: string) {
  const executions = await prisma.splitExecution.findMany({
    where: { userId },
    include: { items: { orderBy: { prioritySnapshot: "asc" } } },
    orderBy: { createdAt: "desc" },
    take: 25,
  });
  return executions.map(formatExecution);
}

export async function processPaymentWebhook(
  providerName: string,
  rawBody: Buffer,
  signatureHeader: string | undefined,
  payload: unknown
) {
  const provider = getPaymentProvider();
  if (provider.name !== providerName.toLowerCase()) {
    throw new AppError(400, "UNSUPPORTED_PROVIDER", `Unknown payment provider: ${providerName}`);
  }

  const signatureValid = provider.verifyWebhookSignature(rawBody, signatureHeader);
  const event = provider.parseWebhookEvent(payload);

  const existing = await prisma.webhookEvent.findUnique({ where: { eventId: event.eventId } });
  if (existing) {
    return { duplicate: true, eventId: event.eventId };
  }

  await prisma.webhookEvent.create({
    data: {
      provider: provider.name,
      eventId: event.eventId,
      eventType: event.type,
      payload: payload as object,
      signatureValid,
    },
  });

  if (!signatureValid) {
    throw new AppError(401, "INVALID_WEBHOOK_SIGNATURE", "Invalid payment webhook signature.");
  }

  if (event.type === "PAY_IN_CONFIRMED" && event.accountReference && event.amountMinor) {
    const salaryAccount = await prisma.salaryAccount.findUnique({
      where: { providerReference: event.accountReference },
    });

    if (salaryAccount) {
      const now = new Date();
      const payCycleKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;

      const deposit = await prisma.salaryDeposit.upsert({
        where: { providerReference: event.providerReference },
        update: { status: "CONFIRMED", confirmedAt: now },
        create: {
          userId: salaryAccount.userId,
          salaryAccountId: salaryAccount.id,
          provider: provider.name,
          providerReference: event.providerReference,
          amountMinor: event.amountMinor,
          currency: event.currency ?? "NGN",
          status: "CONFIRMED",
          payCycleKey,
          rawPayload: payload as object,
          confirmedAt: now,
        },
      });

      await postSalaryDepositCredit({
        reference: `DEP-${deposit.id}`,
        userId: salaryAccount.userId,
        salaryLedgerAccountId: salaryAccount.ledgerAccountId,
        amountMinor: deposit.amountMinor,
        currency: deposit.currency,
        sourceLabel: "External Salary Pay-in",
        destinationLabel: "Salary Account",
        providerReference: deposit.providerReference,
      });

      // Automatically execute split if active rules exist (idempotent per deposit)
      await executeSplitForUser(salaryAccount.userId, {
        triggerType: "AUTOMATIC",
        idempotencyKey: `AUTO:${deposit.id}`,
        salaryDepositId: deposit.id,
        salaryAmountMinor: deposit.amountMinor,
        payCycleKey,
      }).catch((err) => {
        logger.warn({ err, depositId: deposit.id }, "Auto-split skipped or failed after deposit");
      });
    }
  } else if (
    (event.type === "TRANSFER_SUCCESS" ||
      event.type === "TRANSFER_FAILED" ||
      event.type === "TRANSFER_REVERSED") &&
    event.providerReference
  ) {
    const item = await prisma.splitExecutionItem.findUnique({
      where: { providerTransferRef: event.providerReference },
    });

    if (item) {
      if (event.type === "TRANSFER_SUCCESS") {
        await prisma.splitExecutionItem.update({
          where: { id: item.id },
          data: { status: "SUCCESS" },
        });
        if (item.transactionId) {
          await prisma.ledgerTransaction.update({
            where: { id: item.transactionId },
            data: { status: "SUCCESS" },
          });
        }
      } else {
        await prisma.splitExecutionItem.update({
          where: { id: item.id },
          data: { status: "FAILED", skipOrFailureReason: event.failureReason ?? "Transfer failed" },
        });
        if (item.transactionId) {
          await postReversalTransaction(
            item.transactionId,
            event.failureReason ?? "Provider webhook reported transfer failure"
          );
        }
      }

      const siblings = await prisma.splitExecutionItem.findMany({
        where: { splitExecutionId: item.splitExecutionId },
      });
      const nextExecStatus = summarizeExecutionStatus(siblings.map((s) => s.status));
      await prisma.splitExecution.update({
        where: { id: item.splitExecutionId },
        data: {
          status: nextExecStatus,
          completedAt: nextExecStatus !== "PENDING" ? new Date() : null,
        },
      });
    }
  }

  await prisma.webhookEvent.update({
    where: { eventId: event.eventId },
    data: { processedAt: new Date() },
  });

  return { duplicate: false, eventId: event.eventId, type: event.type };
}

function formatExecution(exec: {
  id: string;
  reference: string;
  triggerType: SplitTriggerType;
  payCycleKey: string | null;
  salaryAmountMinor: bigint;
  totalAllocatedWalletsMinor: bigint;
  totalTransferredBeneficiariesMinor: bigint;
  remainingSalaryMinor: bigint;
  status: SplitExecutionStatus;
  createdAt: Date;
  completedAt: Date | null;
  items: Array<{
    id: string;
    ruleNameSnapshot: string;
    destinationType: string;
    destinationLabelSnapshot: string;
    allocationMethodSnapshot: string;
    allocationValueSnapshot: bigint;
    prioritySnapshot: number;
    requestedAmountMinor: bigint;
    allocatedAmountMinor: bigint;
    status: string;
    skipOrFailureReason: string | null;
    retryCount: number;
  }>;
}) {
  return {
    id: exec.id,
    reference: exec.reference,
    triggerType: exec.triggerType,
    payCycleKey: exec.payCycleKey,
    salaryAmountMinor: Number(exec.salaryAmountMinor),
    totalAllocatedWalletsMinor: Number(exec.totalAllocatedWalletsMinor),
    totalTransferredBeneficiariesMinor: Number(exec.totalTransferredBeneficiariesMinor),
    remainingSalaryMinor: Number(exec.remainingSalaryMinor),
    status: exec.status,
    createdAt: exec.createdAt,
    completedAt: exec.completedAt,
    items: exec.items.map((i) => ({
      id: i.id,
      ruleName: i.ruleNameSnapshot,
      destinationType: i.destinationType,
      destinationLabel: i.destinationLabelSnapshot,
      allocationMethod: i.allocationMethodSnapshot,
      allocationValue: Number(i.allocationValueSnapshot),
      priority: i.prioritySnapshot,
      requestedAmountMinor: Number(i.requestedAmountMinor),
      allocatedAmountMinor: Number(i.allocatedAmountMinor),
      status: i.status,
      skipOrFailureReason: i.skipOrFailureReason,
      retryCount: i.retryCount,
    })),
  };
}
