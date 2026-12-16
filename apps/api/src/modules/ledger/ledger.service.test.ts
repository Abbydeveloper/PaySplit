import { describe, expect, it } from "vitest";
import { assertBalancedEntries, computeBalanceFromSums } from "./ledger.service.js";

describe("Double-entry ledger invariants", () => {
  it("accepts balanced two-leg and multi-leg transactions", () => {
    expect(() =>
      assertBalancedEntries([
        { ledgerAccountId: "acc-1", direction: "DEBIT", amountMinor: 600_000_00n },
        { ledgerAccountId: "acc-2", direction: "CREDIT", amountMinor: 600_000_00n },
      ])
    ).not.toThrow();

    expect(() =>
      assertBalancedEntries([
        { ledgerAccountId: "salary", direction: "DEBIT", amountMinor: 350_000_00n },
        { ledgerAccountId: "wallet-1", direction: "CREDIT", amountMinor: 200_000_00n },
        { ledgerAccountId: "clearing", direction: "CREDIT", amountMinor: 150_000_00n },
      ])
    ).not.toThrow();
  });

  it("rejects unbalanced entries where debits != credits", () => {
    expect(() =>
      assertBalancedEntries([
        { ledgerAccountId: "acc-1", direction: "DEBIT", amountMinor: 100_00n },
        { ledgerAccountId: "acc-2", direction: "CREDIT", amountMinor: 99_99n },
      ])
    ).toThrow(/Double-entry invariant violated/);
  });

  it("rejects fewer than two entries or non-positive amounts", () => {
    expect(() =>
      assertBalancedEntries([
        { ledgerAccountId: "acc-1", direction: "DEBIT", amountMinor: 100_00n },
      ])
    ).toThrow(/at least two entries/);

    expect(() =>
      assertBalancedEntries([
        { ledgerAccountId: "acc-1", direction: "DEBIT", amountMinor: 0n },
        { ledgerAccountId: "acc-2", direction: "CREDIT", amountMinor: 0n },
      ])
    ).toThrow(/positive integer/);
  });

  it("computes normal balances for ASSET vs LIABILITY accounts", () => {
    // Settlement ASSET account: debited 600,000 NGN -> balance +600,000 NGN
    expect(computeBalanceFromSums("ASSET", 600_000_00n, 0n)).toBe(600_000_00n);

    // User Salary LIABILITY account: credited 600,000 NGN, debited 350,000 NGN -> +250,000 NGN
    expect(computeBalanceFromSums("LIABILITY", 350_000_00n, 600_000_00n)).toBe(250_000_00n);
  });

  it("conserves money across deposit, wallet allocation, payout, and reversal", () => {
    // Simulate balances in minor units (kobo)
    let settlementDebit = 0n;
    let settlementCredit = 0n;
    let salaryDebit = 0n;
    let salaryCredit = 0n;
    let walletDebit = 0n;
    let walletCredit = 0n;
    let clearingDebit = 0n;
    let clearingCredit = 0n;

    // 1. Salary deposit 600,000 NGN
    const deposit = 600_000_00n;
    settlementDebit += deposit;
    salaryCredit += deposit;

    // 2. Allocate 200,000 NGN to savings wallet
    const walletAlloc = 200_000_00n;
    salaryDebit += walletAlloc;
    walletCredit += walletAlloc;

    // 3. Beneficiary payout 100,000 NGN
    const payout = 100_000_00n;
    salaryDebit += payout;
    clearingCredit += payout;

    // 4. Reversal of failed beneficiary payout
    clearingDebit += payout;
    salaryCredit += payout;

    const settlementBal = computeBalanceFromSums("ASSET", settlementDebit, settlementCredit);
    const salaryBal = computeBalanceFromSums("LIABILITY", salaryDebit, salaryCredit);
    const walletBal = computeBalanceFromSums("LIABILITY", walletDebit, walletCredit);
    const clearingBal = computeBalanceFromSums("LIABILITY", clearingDebit, clearingCredit);

    // Accounting equation: Assets === Liabilities
    expect(settlementBal).toBe(salaryBal + walletBal + clearingBal);
    expect(salaryBal).toBe(400_000_00n);
    expect(walletBal).toBe(200_000_00n);
    expect(clearingBal).toBe(0n);
  });
});
