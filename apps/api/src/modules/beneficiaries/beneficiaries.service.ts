import { BENEFICIARY_CATEGORIES } from "@paysplit/shared";
import { z } from "zod";
import { getPaymentProvider } from "../../adapters/payment/index.js";
import { recordAuditLog } from "../../lib/audit.js";
import { maskIdentifier } from "../../lib/crypto.js";
import { AppError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";

interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

export const resolveBankAccountSchema = z.object({
  accountNumber: z.string().trim().regex(/^\d{10}$/, "Account number must be 10 digits"),
  bankCode: z.string().trim().min(2).max(16),
});

export const createBeneficiarySchema = z.object({
  name: z.string().trim().min(2).max(80),
  category: z.enum(BENEFICIARY_CATEGORIES),
  bankName: z.string().trim().min(2).max(100),
  bankCode: z.string().trim().min(2).max(16),
  accountNumber: z.string().trim().regex(/^\d{10}$/, "Account number must be 10 digits"),
  accountName: z.string().trim().min(2).max(120),
  narration: z.string().trim().max(120).optional(),
});

export const updateBeneficiarySchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  category: z.enum(BENEFICIARY_CATEGORIES).optional(),
  narration: z.string().trim().max(120).optional().nullable(),
});

export async function listSupportedBanks(countryCode = "NG") {
  const provider = getPaymentProvider();
  return provider.listBanks(countryCode);
}

export async function resolveRecipientBankAccount(
  input: z.infer<typeof resolveBankAccountSchema>
) {
  const provider = getPaymentProvider();
  return provider.resolveBankAccount(input.accountNumber, input.bankCode);
}

export async function listBeneficiariesForUser(userId: string) {
  const items = await prisma.beneficiary.findMany({
    where: { userId, isArchived: false },
    include: { splitRule: { select: { id: true, status: true } } },
    orderBy: { createdAt: "asc" },
  });

  return items.map((b) => ({
    id: b.id,
    name: b.name,
    category: b.category,
    bankName: b.bankName,
    bankCode: b.bankCode,
    accountNumberMasked: b.accountNumberMasked,
    accountName: b.accountName,
    narration: b.narration,
    hasSplitRule: Boolean(b.splitRule),
    splitRuleStatus: b.splitRule?.status ?? null,
    createdAt: b.createdAt,
  }));
}

export async function createBeneficiary(
  userId: string,
  input: z.infer<typeof createBeneficiarySchema>,
  meta: RequestMeta
) {
  const created = await prisma.beneficiary.create({
    data: {
      userId,
      name: input.name,
      category: input.category,
      bankName: input.bankName,
      bankCode: input.bankCode,
      accountNumber: input.accountNumber,
      accountNumberMasked: maskIdentifier(input.accountNumber, 4),
      accountName: input.accountName,
      narration: input.narration,
    },
  });

  await recordAuditLog({
    actorUserId: userId,
    actorRole: "CUSTOMER",
    action: "BENEFICIARY_CREATED",
    resourceType: "Beneficiary",
    resourceId: created.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    metadata: { bankCode: created.bankCode, category: created.category },
  });

  return {
    id: created.id,
    name: created.name,
    category: created.category,
    bankName: created.bankName,
    bankCode: created.bankCode,
    accountNumberMasked: created.accountNumberMasked,
    accountName: created.accountName,
    narration: created.narration,
    hasSplitRule: false,
    splitRuleStatus: null,
    createdAt: created.createdAt,
  };
}

export async function updateBeneficiary(
  userId: string,
  beneficiaryId: string,
  input: z.infer<typeof updateBeneficiarySchema>,
  meta: RequestMeta
) {
  const existing = await prisma.beneficiary.findFirst({
    where: { id: beneficiaryId, userId, isArchived: false },
  });
  if (!existing) {
    throw new AppError(404, "BENEFICIARY_NOT_FOUND", "Beneficiary not found.");
  }

  const updated = await prisma.beneficiary.update({
    where: { id: beneficiaryId },
    data: {
      name: input.name,
      category: input.category,
      narration: input.narration === null ? null : input.narration,
    },
  });

  await recordAuditLog({
    actorUserId: userId,
    actorRole: "CUSTOMER",
    action: "BENEFICIARY_UPDATED",
    resourceType: "Beneficiary",
    resourceId: updated.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return {
    id: updated.id,
    name: updated.name,
    category: updated.category,
    bankName: updated.bankName,
    bankCode: updated.bankCode,
    accountNumberMasked: updated.accountNumberMasked,
    accountName: updated.accountName,
    narration: updated.narration,
  };
}

export async function archiveBeneficiary(
  userId: string,
  beneficiaryId: string,
  meta: RequestMeta
) {
  const existing = await prisma.beneficiary.findFirst({
    where: { id: beneficiaryId, userId, isArchived: false },
    include: { splitRule: true },
  });
  if (!existing) {
    throw new AppError(404, "BENEFICIARY_NOT_FOUND", "Beneficiary not found.");
  }

  await prisma.$transaction(async (tx) => {
    if (existing.splitRule) {
      await tx.splitRule.delete({ where: { id: existing.splitRule.id } });
    }
    await tx.beneficiary.update({
      where: { id: beneficiaryId },
      data: { isArchived: true },
    });
  });

  await recordAuditLog({
    actorUserId: userId,
    actorRole: "CUSTOMER",
    action: "BENEFICIARY_ARCHIVED",
    resourceType: "Beneficiary",
    resourceId: beneficiaryId,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });
}
