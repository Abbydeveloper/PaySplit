import type {
  LedgerAccountType,
  LedgerEntryDirection,
  Prisma,
  TransactionStatus,
  TransactionType,
} from "@prisma/client";
import { AppError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";

export type DbClient = Prisma.TransactionClient | typeof prisma;

export interface LedgerEntryInput {
  ledgerAccountId: string;
  direction: LedgerEntryDirection;
  amountMinor: bigint;
}

export interface PostLedgerTransactionInput {
  reference: string;
  userId?: string;
  type: TransactionType;
  status?: TransactionStatus;
  currency?: string;
  amountMinor: bigint;
  feeMinor?: bigint;
  description: string;
  sourceLabel: string;
  destinationLabel: string;
  walletId?: string;
  beneficiaryId?: string;
  splitExecutionId?: string;
  providerReference?: string;
  failureReason?: string;
  reversedTransactionId?: string;
  metadata?: Prisma.InputJsonValue;
  entries: LedgerEntryInput[];
}

export const SYSTEM_ACCOUNTS = {
  settlement: (currency = "NGN") => ({
    code: `SYS:SETTLEMENT:${currency}`,
    name: `PaySplit Provider Settlement (${currency})`,
    type: "ASSET" as LedgerAccountType,
  }),
  payoutClearing: (currency = "NGN") => ({
    code: `SYS:PAYOUT_CLEARING:${currency}`,
    name: `PaySplit External Payout Clearing (${currency})`,
    type: "LIABILITY" as LedgerAccountType,
  }),
  fees: (currency = "NGN") => ({
    code: `SYS:FEES:${currency}`,
    name: `PaySplit Transfer Fees (${currency})`,
    type: "REVENUE" as LedgerAccountType,
  }),
} as const;

/**
 * Pure double-entry invariant check:
 * - At least 2 legs
 * - Every leg strictly positive (> 0)
 * - Sum of DEBIT legs equals sum of CREDIT legs exactly
 */
export function assertBalancedEntries(entries: readonly LedgerEntryInput[]): void {
  if (entries.length < 2) {
    throw new AppError(
      500,
      "LEDGER_UNBALANCED",
      "A ledger transaction must contain at least two entries."
    );
  }

  let debitTotal = 0n;
  let creditTotal = 0n;

  for (const entry of entries) {
    if (entry.amountMinor <= 0n) {
      throw new AppError(
        400,
        "INVALID_LEDGER_AMOUNT",
        "Ledger entry amount must be a positive integer in minor units."
      );
    }
    if (entry.direction === "DEBIT") {
      debitTotal += entry.amountMinor;
    } else {
      creditTotal += entry.amountMinor;
    }
  }

  if (debitTotal !== creditTotal) {
    throw new AppError(
      500,
      "LEDGER_UNBALANCED",
      `Double-entry invariant violated: debits (${debitTotal}) != credits (${creditTotal}).`
    );
  }
}

/**
 * Normal balance calculation:
 * - ASSET & EXPENSE increase with DEBIT
 * - LIABILITY, EQUITY & REVENUE increase with CREDIT
 */
export function computeBalanceFromSums(
  accountType: LedgerAccountType,
  debitSum: bigint,
  creditSum: bigint
): bigint {
  if (accountType === "ASSET" || accountType === "EXPENSE") {
    return debitSum - creditSum;
  }
  return creditSum - debitSum;
}

export async function ensureSystemLedgerAccount(
  spec: { code: string; name: string; type: LedgerAccountType },
  currency = "NGN",
  db: DbClient = prisma
) {
  return db.ledgerAccount.upsert({
    where: { code: spec.code },
    update: {},
    create: {
      code: spec.code,
      name: spec.name,
      type: spec.type,
      currency,
    },
  });
}

export async function createUserLedgerAccount(
  input: {
    code: string;
    name: string;
    userId: string;
    currency?: string;
  },
  db: DbClient = prisma
) {
  return db.ledgerAccount.upsert({
    where: { code: input.code },
    update: {},
    create: {
      code: input.code,
      name: input.name,
      type: "LIABILITY",
      currency: input.currency ?? "NGN",
      userId: input.userId,
    },
  });
}

export async function getAccountBalances(
  ledgerAccountIds: string[],
  db: DbClient = prisma
): Promise<Map<string, bigint>> {
  const uniqueIds = Array.from(new Set(ledgerAccountIds));
  const result = new Map<string, bigint>();
  if (uniqueIds.length === 0) return result;

  const [accounts, grouped] = await Promise.all([
    db.ledgerAccount.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true, type: true },
    }),
    db.ledgerEntry.groupBy({
      by: ["ledgerAccountId", "direction"],
      where: { ledgerAccountId: { in: uniqueIds } },
      _sum: { amountMinor: true },
    }),
  ]);

  const sums = new Map<string, { debit: bigint; credit: bigint }>();
  for (const row of grouped) {
    const cur = sums.get(row.ledgerAccountId) ?? { debit: 0n, credit: 0n };
    const amt = row._sum.amountMinor ?? 0n;
    if (row.direction === "DEBIT") cur.debit += amt;
    else cur.credit += amt;
    sums.set(row.ledgerAccountId, cur);
  }

  for (const acc of accounts) {
    const s = sums.get(acc.id) ?? { debit: 0n, credit: 0n };
    result.set(acc.id, computeBalanceFromSums(acc.type, s.debit, s.credit));
  }

  return result;
}

export async function getAccountBalance(
  ledgerAccountId: string,
  db: DbClient = prisma
): Promise<bigint> {
  const map = await getAccountBalances([ledgerAccountId], db);
  return map.get(ledgerAccountId) ?? 0n;
}

/**
 * Posts a balanced double-entry transaction idempotently by `reference`.
 */
export async function postLedgerTransaction(
  input: PostLedgerTransactionInput,
  db: DbClient = prisma
) {
  assertBalancedEntries(input.entries);

  const existing = await db.ledgerTransaction.findUnique({
    where: { reference: input.reference },
    include: { entries: true },
  });
  if (existing) {
    return existing;
  }

  return db.ledgerTransaction.create({
    data: {
      reference: input.reference,
      userId: input.userId,
      type: input.type,
      status: input.status ?? "SUCCESS",
      currency: input.currency ?? "NGN",
      amountMinor: input.amountMinor,
      feeMinor: input.feeMinor ?? 0n,
      description: input.description,
      sourceLabel: input.sourceLabel,
      destinationLabel: input.destinationLabel,
      walletId: input.walletId,
      beneficiaryId: input.beneficiaryId,
      splitExecutionId: input.splitExecutionId,
      providerReference: input.providerReference,
      failureReason: input.failureReason,
      reversedTransactionId: input.reversedTransactionId,
      metadata: input.metadata,
      entries: {
        create: input.entries.map((entry) => ({
          ledgerAccountId: entry.ledgerAccountId,
          direction: entry.direction,
          amountMinor: entry.amountMinor,
        })),
      },
    },
    include: { entries: true },
  });
}

/**
 * Credits a user's dedicated salary account from the provider settlement asset account.
 */
export async function postSalaryDepositCredit(
  input: {
    reference: string;
    userId: string;
    salaryLedgerAccountId: string;
    amountMinor: bigint;
    currency?: string;
    sourceLabel: string;
    destinationLabel: string;
    providerReference?: string;
    description?: string;
    metadata?: Prisma.InputJsonValue;
  },
  db: DbClient = prisma
) {
  const currency = input.currency ?? "NGN";
  const settlement = await ensureSystemLedgerAccount(
    SYSTEM_ACCOUNTS.settlement(currency),
    currency,
    db
  );

  return postLedgerTransaction(
    {
      reference: input.reference,
      userId: input.userId,
      type: "SALARY_IN",
      status: "SUCCESS",
      currency,
      amountMinor: input.amountMinor,
      description: input.description ?? "Salary deposit confirmed",
      sourceLabel: input.sourceLabel,
      destinationLabel: input.destinationLabel,
      providerReference: input.providerReference,
      metadata: input.metadata,
      entries: [
        { ledgerAccountId: settlement.id, direction: "DEBIT", amountMinor: input.amountMinor },
        {
          ledgerAccountId: input.salaryLedgerAccountId,
          direction: "CREDIT",
          amountMinor: input.amountMinor,
        },
      ],
    },
    db
  );
}

/**
 * Moves funds atomically between two user LIABILITY accounts (Salary <-> Wallet).
 * Enforces sufficient balance on the source account before posting.
 */
export async function postInternalMove(
  input: {
    reference: string;
    userId: string;
    type: "WALLET_ALLOCATION" | "WALLET_TO_SALARY";
    fromLedgerAccountId: string;
    toLedgerAccountId: string;
    amountMinor: bigint;
    currency?: string;
    sourceLabel: string;
    destinationLabel: string;
    description: string;
    walletId?: string;
    splitExecutionId?: string;
    metadata?: Prisma.InputJsonValue;
  },
  db: DbClient = prisma
) {
  if (input.amountMinor <= 0n) {
    throw new AppError(400, "INVALID_AMOUNT", "Transfer amount must be greater than zero.");
  }

  // Idempotency shortcut before checking balance
  const existing = await db.ledgerTransaction.findUnique({
    where: { reference: input.reference },
    include: { entries: true },
  });
  if (existing) return existing;

  const sourceBalance = await getAccountBalance(input.fromLedgerAccountId, db);
  if (sourceBalance < input.amountMinor) {
    throw new AppError(
      400,
      "INSUFFICIENT_FUNDS",
      "Insufficient balance in the source account for this transfer."
    );
  }

  return postLedgerTransaction(
    {
      reference: input.reference,
      userId: input.userId,
      type: input.type,
      status: "SUCCESS",
      currency: input.currency ?? "NGN",
      amountMinor: input.amountMinor,
      description: input.description,
      sourceLabel: input.sourceLabel,
      destinationLabel: input.destinationLabel,
      walletId: input.walletId,
      splitExecutionId: input.splitExecutionId,
      metadata: input.metadata,
      entries: [
        {
          ledgerAccountId: input.fromLedgerAccountId,
          direction: "DEBIT",
          amountMinor: input.amountMinor,
        },
        {
          ledgerAccountId: input.toLedgerAccountId,
          direction: "CREDIT",
          amountMinor: input.amountMinor,
        },
      ],
    },
    db
  );
}

/**
 * Reserves funds from the user's Salary Account into the Payout Clearing account
 * for an external beneficiary transfer.
 */
export async function postBeneficiaryTransferDebit(
  input: {
    reference: string;
    userId: string;
    salaryLedgerAccountId: string;
    amountMinor: bigint;
    feeMinor?: bigint;
    currency?: string;
    sourceLabel: string;
    destinationLabel: string;
    description: string;
    beneficiaryId: string;
    splitExecutionId?: string;
    providerReference?: string;
    status?: TransactionStatus;
    metadata?: Prisma.InputJsonValue;
  },
  db: DbClient = prisma
) {
  if (input.amountMinor <= 0n) {
    throw new AppError(400, "INVALID_AMOUNT", "Transfer amount must be greater than zero.");
  }

  const existing = await db.ledgerTransaction.findUnique({
    where: { reference: input.reference },
    include: { entries: true },
  });
  if (existing) return existing;

  const balance = await getAccountBalance(input.salaryLedgerAccountId, db);
  if (balance < input.amountMinor) {
    throw new AppError(
      400,
      "INSUFFICIENT_FUNDS",
      "Insufficient balance in salary account for beneficiary transfer."
    );
  }

  const currency = input.currency ?? "NGN";
  const clearing = await ensureSystemLedgerAccount(
    SYSTEM_ACCOUNTS.payoutClearing(currency),
    currency,
    db
  );

  return postLedgerTransaction(
    {
      reference: input.reference,
      userId: input.userId,
      type: "BENEFICIARY_TRANSFER",
      status: input.status ?? "PENDING",
      currency,
      amountMinor: input.amountMinor,
      feeMinor: input.feeMinor ?? 0n,
      description: input.description,
      sourceLabel: input.sourceLabel,
      destinationLabel: input.destinationLabel,
      beneficiaryId: input.beneficiaryId,
      splitExecutionId: input.splitExecutionId,
      providerReference: input.providerReference,
      metadata: input.metadata,
      entries: [
        {
          ledgerAccountId: input.salaryLedgerAccountId,
          direction: "DEBIT",
          amountMinor: input.amountMinor,
        },
        { ledgerAccountId: clearing.id, direction: "CREDIT", amountMinor: input.amountMinor },
      ],
    },
    db
  );
}

/**
 * Creates an immutable inverse REVERSAL transaction flipping every DEBIT <-> CREDIT.
 * Idempotent via `REV:<original.reference>`.
 */
export async function postReversalTransaction(
  originalTransactionId: string,
  reason: string,
  db: DbClient = prisma
) {
  const original = await db.ledgerTransaction.findUnique({
    where: { id: originalTransactionId },
    include: { entries: true },
  });

  if (!original) {
    throw new AppError(404, "TRANSACTION_NOT_FOUND", "Original ledger transaction not found.");
  }

  const reversalRef = `REV:${original.reference}`;
  const existingReversal = await db.ledgerTransaction.findUnique({
    where: { reference: reversalRef },
    include: { entries: true },
  });
  if (existingReversal) {
    return existingReversal;
  }

  const inverseEntries: LedgerEntryInput[] = original.entries.map((entry) => ({
    ledgerAccountId: entry.ledgerAccountId,
    direction: entry.direction === "DEBIT" ? "CREDIT" : "DEBIT",
    amountMinor: entry.amountMinor,
  }));

  const reversal = await postLedgerTransaction(
    {
      reference: reversalRef,
      userId: original.userId ?? undefined,
      type: "REVERSAL",
      status: "SUCCESS",
      currency: original.currency,
      amountMinor: original.amountMinor,
      description: `Reversal of ${original.reference}: ${reason}`,
      sourceLabel: original.destinationLabel,
      destinationLabel: original.sourceLabel,
      walletId: original.walletId ?? undefined,
      beneficiaryId: original.beneficiaryId ?? undefined,
      splitExecutionId: original.splitExecutionId ?? undefined,
      reversedTransactionId: original.id,
      metadata: { reason, originalReference: original.reference },
      entries: inverseEntries,
    },
    db
  );

  await db.ledgerTransaction.update({
    where: { id: original.id },
    data: { status: "REVERSED", failureReason: reason },
  });

  return reversal;
}
