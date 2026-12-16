import type { AllocationMethod, DestinationType } from "@prisma/client";

export interface SplitRuleCandidate {
  id: string;
  name: string;
  destinationType: DestinationType;
  walletId: string | null;
  beneficiaryId: string | null;
  destinationLabel: string;
  allocationMethod: AllocationMethod;
  /** For FIXED: minor units (kobo). For PERCENTAGE: basis points (1000 = 10.00%). */
  allocationValue: bigint;
  priority: number;
  createdAt: Date;
}

export interface PlannedAllocationItem {
  rule: SplitRuleCandidate;
  requestedAmountMinor: bigint;
  allocatedAmountMinor: bigint;
  availableBeforeMinor: bigint;
  skipped: boolean;
  skipReason?: string;
}

export interface SplitPlan {
  salaryAmountMinor: bigint;
  totalAllocatedWalletsMinor: bigint;
  totalAllocatedBeneficiariesMinor: bigint;
  remainingSalaryMinor: bigint;
  items: PlannedAllocationItem[];
}

export const MAX_PERCENTAGE_BPS = 10_000n;

/**
 * Computes requested amount for a single rule from the ORIGINAL confirmed salary amount.
 * Uses integer floor division for percentages so allocations never exceed available kobo.
 */
export function computeRuleRequestedMinor(
  originalSalaryMinor: bigint,
  method: AllocationMethod,
  value: bigint
): bigint {
  if (method === "FIXED") {
    return value;
  }
  return (originalSalaryMinor * value) / MAX_PERCENTAGE_BPS;
}

/**
 * Pure, deterministic split planner:
 * 1. Orders rules by priority ASC (1 highest .. 10 lowest), then createdAt ASC.
 * 2. Percentage rules always compute against the ORIGINAL confirmed salary.
 * 3. If remaining funds < requested amount, the rule is SKIPPED (never partially fulfilled).
 * 4. Remainder stays in the dedicated salary collection account.
 */
export function buildDeterministicSplitPlan(
  salaryAmountMinor: bigint,
  rules: readonly SplitRuleCandidate[]
): SplitPlan {
  const ordered = [...rules].sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return a.createdAt.getTime() - b.createdAt.getTime();
  });

  let remaining = salaryAmountMinor;
  let totalWallets = 0n;
  let totalBeneficiaries = 0n;
  const items: PlannedAllocationItem[] = [];

  for (const rule of ordered) {
    const requested = computeRuleRequestedMinor(
      salaryAmountMinor,
      rule.allocationMethod,
      rule.allocationValue
    );
    const availableBefore = remaining;

    if (requested <= 0n) {
      items.push({
        rule,
        requestedAmountMinor: requested,
        allocatedAmountMinor: 0n,
        availableBeforeMinor: availableBefore,
        skipped: true,
        skipReason: "Computed allocation amount is zero.",
      });
      continue;
    }

    if (remaining < requested) {
      items.push({
        rule,
        requestedAmountMinor: requested,
        allocatedAmountMinor: 0n,
        availableBeforeMinor: availableBefore,
        skipped: true,
        skipReason: `Insufficient funds: needed ${requested} minor units, available ${remaining}.`,
      });
      continue;
    }

    remaining -= requested;
    if (rule.destinationType === "WALLET") {
      totalWallets += requested;
    } else {
      totalBeneficiaries += requested;
    }

    items.push({
      rule,
      requestedAmountMinor: requested,
      allocatedAmountMinor: requested,
      availableBeforeMinor: availableBefore,
      skipped: false,
    });
  }

  return {
    salaryAmountMinor,
    totalAllocatedWalletsMinor: totalWallets,
    totalAllocatedBeneficiariesMinor: totalBeneficiaries,
    remainingSalaryMinor: remaining,
    items,
  };
}
