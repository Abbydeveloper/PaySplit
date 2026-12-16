import { getPaymentProvider } from "../../adapters/payment/index.js";
import { logger } from "../../lib/logger.js";
import { prisma } from "../../lib/prisma.js";
import { postReversalTransaction } from "../ledger/ledger.service.js";
import { executeSplitForUser } from "./splits.service.js";

const SCHEDULER_LOCK_KEY = 420_771;

/**
 * Runs one reconciliation tick behind a PostgreSQL advisory lock so concurrent
 * instances never double-process a pay cycle or pending disbursement.
 */
export async function runReconciliationTick(): Promise<void> {
  const lockRows = await prisma.$queryRaw<Array<{ locked: boolean }>>`
    SELECT pg_try_advisory_lock(${SCHEDULER_LOCK_KEY}) AS locked
  `;
  if (!lockRows[0]?.locked) {
    return;
  }

  try {
    // 1. Trigger automatic splits for confirmed salary deposits not yet executed
    const unsplitDeposits = await prisma.salaryDeposit.findMany({
      where: {
        status: "CONFIRMED",
        splitExecutions: { none: {} },
      },
      take: 20,
    });

    for (const deposit of unsplitDeposits) {
      await executeSplitForUser(deposit.userId, {
        triggerType: "AUTOMATIC",
        idempotencyKey: `AUTO:${deposit.id}`,
        salaryDepositId: deposit.id,
        salaryAmountMinor: deposit.amountMinor,
        payCycleKey: deposit.payCycleKey,
      }).catch((err) => {
        logger.warn({ err, depositId: deposit.id }, "Scheduled auto-split skipped");
      });
    }

    // 2. Poll pending beneficiary disbursements for status updates
    const pendingItems = await prisma.splitExecutionItem.findMany({
      where: {
        status: "PENDING",
        destinationType: "BENEFICIARY",
        providerTransferRef: { not: null },
      },
      take: 20,
    });

    if (pendingItems.length > 0) {
      const provider = getPaymentProvider();
      for (const item of pendingItems) {
        if (!item.providerTransferRef) continue;
        try {
          const status = await provider.getTransferStatus(item.providerTransferRef);
          if (status.status === "SUCCESS") {
            await prisma.splitExecutionItem.update({
              where: { id: item.id },
              data: { status: "SUCCESS" },
            });
            if (item.transactionId) {
              await prisma.ledgerTransaction.update({
                where: { id: item.transactionId },
                data: { status: "SUCCESS", feeMinor: status.feeMinor },
              });
            }
          } else if (status.status === "FAILED" || status.status === "REVERSED") {
            await prisma.splitExecutionItem.update({
              where: { id: item.id },
              data: { status: "FAILED", skipOrFailureReason: "Provider reported transfer failure" },
            });
            if (item.transactionId) {
              await postReversalTransaction(item.transactionId, "Reconciled provider transfer failure");
            }
          }
        } catch (err) {
          logger.debug({ err, itemId: item.id }, "Pending transfer poll deferred");
        }
      }
    }
  } finally {
    await prisma.$queryRaw`SELECT pg_advisory_unlock(${SCHEDULER_LOCK_KEY})`.catch(() => {});
  }
}

export function startSplitScheduler(intervalMs = 60_000): NodeJS.Timeout {
  logger.info({ intervalMs }, "Starting PaySplit reconciliation scheduler");
  return setInterval(() => {
    runReconciliationTick().catch((err) => {
      logger.error({ err }, "Reconciliation scheduler tick failed");
    });
  }, intervalMs);
}
