import { describe, expect, it } from "vitest";
import { buildDeterministicSplitPlan, type SplitRuleCandidate } from "./split-calculator.js";

function makeRule(overrides: Partial<SplitRuleCandidate>): SplitRuleCandidate {
  return {
    id: overrides.id ?? "r1",
    name: overrides.name ?? "Rule",
    destinationType: overrides.destinationType ?? "WALLET",
    walletId: overrides.walletId ?? "w1",
    beneficiaryId: overrides.beneficiaryId ?? null,
    destinationLabel: overrides.destinationLabel ?? "Savings",
    allocationMethod: overrides.allocationMethod ?? "FIXED",
    allocationValue: overrides.allocationValue ?? 10_000_00n,
    priority: overrides.priority ?? 1,
    createdAt: overrides.createdAt ?? new Date("2026-12-01T00:00:00Z"),
  };
}

describe("buildDeterministicSplitPlan", () => {
  it("matches the assessment example (600,000 NGN salary)", () => {
    const salary = 600_000_00n;
    const plan = buildDeterministicSplitPlan(salary, [
      makeRule({
        id: "tithe",
        name: "10% Destination",
        destinationType: "WALLET",
        allocationMethod: "PERCENTAGE",
        allocationValue: 1000n, // 10.00%
        priority: 1,
      }),
      makeRule({
        id: "mum",
        name: "Mum",
        destinationType: "BENEFICIARY",
        walletId: null,
        beneficiaryId: "b1",
        allocationMethod: "FIXED",
        allocationValue: 100_000_00n,
        priority: 2,
      }),
      makeRule({
        id: "brother",
        name: "Brother",
        destinationType: "BENEFICIARY",
        walletId: null,
        beneficiaryId: "b2",
        allocationMethod: "FIXED",
        allocationValue: 50_000_00n,
        priority: 3,
      }),
      makeRule({
        id: "savings",
        name: "Savings",
        destinationType: "WALLET",
        walletId: "w2",
        allocationMethod: "FIXED",
        allocationValue: 200_000_00n,
        priority: 4,
      }),
    ]);

    expect(plan.totalAllocatedWalletsMinor).toBe(260_000_00n);
    expect(plan.totalAllocatedBeneficiariesMinor).toBe(150_000_00n);
    expect(plan.remainingSalaryMinor).toBe(190_000_00n);
    expect(
      plan.totalAllocatedWalletsMinor +
        plan.totalAllocatedBeneficiariesMinor +
        plan.remainingSalaryMinor
    ).toBe(salary);
  });

  it("skips (never partially fulfills) rules that exceed remaining funds and continues to smaller rules", () => {
    const salary = 120_000_00n;
    const plan = buildDeterministicSplitPlan(salary, [
      makeRule({ id: "r1", priority: 1, allocationValue: 80_000_00n }),
      makeRule({ id: "r2", priority: 2, allocationValue: 50_000_00n }), // Needs 50k, only 40k left -> SKIP
      makeRule({ id: "r3", priority: 3, allocationValue: 30_000_00n }), // Fits in 40k -> EXECUTE
    ]);

    expect(plan.items[0]?.skipped).toBe(false);
    expect(plan.items[0]?.allocatedAmountMinor).toBe(80_000_00n);
    expect(plan.items[1]?.skipped).toBe(true);
    expect(plan.items[1]?.allocatedAmountMinor).toBe(0n);
    expect(plan.items[2]?.skipped).toBe(false);
    expect(plan.items[2]?.allocatedAmountMinor).toBe(30_000_00n);
    expect(plan.remainingSalaryMinor).toBe(10_000_00n);
  });

  it("calculates percentage rules from the original salary and floors fractional kobo safely", () => {
    const salary = 10_000n; // 100.00 NGN
    const plan = buildDeterministicSplitPlan(salary, [
      makeRule({
        id: "p1",
        priority: 1,
        allocationMethod: "PERCENTAGE",
        allocationValue: 3333n, // 33.33%
      }),
      makeRule({
        id: "p2",
        priority: 2,
        allocationMethod: "PERCENTAGE",
        allocationValue: 3333n, // 33.33% of ORIGINAL 10,000, not remaining
      }),
    ]);

    expect(plan.items[0]?.allocatedAmountMinor).toBe(3333n);
    expect(plan.items[1]?.allocatedAmountMinor).toBe(3333n);
    expect(plan.remainingSalaryMinor).toBe(3334n);
  });

  it("breaks priority ties deterministically by createdAt ascending", () => {
    const salary = 50_000_00n;
    const plan = buildDeterministicSplitPlan(salary, [
      makeRule({
        id: "later",
        priority: 1,
        allocationValue: 40_000_00n,
        createdAt: new Date("2026-12-02T00:00:00Z"),
      }),
      makeRule({
        id: "earlier",
        priority: 1,
        allocationValue: 40_000_00n,
        createdAt: new Date("2026-12-01T00:00:00Z"),
      }),
    ]);

    expect(plan.items[0]?.rule.id).toBe("earlier");
    expect(plan.items[0]?.skipped).toBe(false);
    expect(plan.items[1]?.rule.id).toBe("later");
    expect(plan.items[1]?.skipped).toBe(true);
  });
});
