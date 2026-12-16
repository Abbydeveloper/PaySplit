import type { AllocationMethod, SplitExecutionStatus, SplitRuleStatus } from "@paysplit/shared";
import { apiFetch } from "./api";

export interface SplitRuleDto {
  id: string;
  name: string;
  destinationType: "WALLET" | "BENEFICIARY";
  walletId: string | null;
  beneficiaryId: string | null;
  destinationLabel: string;
  allocationMethod: AllocationMethod;
  allocationValue: number;
  priority: number;
  status: SplitRuleStatus;
  createdAt: string;
}

export interface SplitPreviewPlanDto {
  salaryAmountMinor: number;
  totalAllocatedWalletsMinor: number;
  totalAllocatedBeneficiariesMinor: number;
  remainingSalaryMinor: number;
  items: Array<{
    ruleId: string;
    ruleName: string;
    destinationType: "WALLET" | "BENEFICIARY";
    destinationLabel: string;
    priority: number;
    allocationMethod: AllocationMethod;
    allocationValue: number;
    requestedAmountMinor: number;
    allocatedAmountMinor: number;
    availableBeforeMinor: number;
    skipped: boolean;
    skipReason: string | null;
  }>;
}

export interface SplitExecutionDto {
  id: string;
  reference: string;
  triggerType: "AUTOMATIC" | "MANUAL";
  payCycleKey: string | null;
  salaryAmountMinor: number;
  totalAllocatedWalletsMinor: number;
  totalTransferredBeneficiariesMinor: number;
  remainingSalaryMinor: number;
  status: SplitExecutionStatus;
  createdAt: string;
  completedAt: string | null;
  items: Array<{
    id: string;
    ruleName: string;
    destinationType: "WALLET" | "BENEFICIARY";
    destinationLabel: string;
    allocationMethod: AllocationMethod;
    allocationValue: number;
    priority: number;
    requestedAmountMinor: number;
    allocatedAmountMinor: number;
    status: string;
    skipOrFailureReason: string | null;
    retryCount: number;
  }>;
}

export const splitsApi = {
  listRules() {
    return apiFetch<{ rules: SplitRuleDto[] }>("/splits/rules");
  },
  createRule(payload: {
    name: string;
    destinationType: "WALLET" | "BENEFICIARY";
    walletId?: string;
    beneficiaryId?: string;
    allocationMethod: AllocationMethod;
    allocationValue: number;
    priority: number;
    status?: SplitRuleStatus;
  }) {
    return apiFetch<{ rule: SplitRuleDto }>("/splits/rules", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateRule(
    id: string,
    payload: {
      name?: string;
      allocationMethod?: AllocationMethod;
      allocationValue?: number;
      priority?: number;
      status?: SplitRuleStatus;
    }
  ) {
    return apiFetch<{ rule: SplitRuleDto }>(`/splits/rules/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  deleteRule(id: string) {
    return apiFetch<void>(`/splits/rules/${id}`, { method: "DELETE" });
  },
  preview(salaryAmountMinor: number) {
    return apiFetch<{ plan: SplitPreviewPlanDto }>("/splits/preview", {
      method: "POST",
      body: JSON.stringify({ salaryAmountMinor }),
    });
  },
  runNow(payload: { amountMinor?: number; idempotencyKey?: string } = {}) {
    return apiFetch<{ execution: SplitExecutionDto }>("/splits/run", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  listExecutions() {
    return apiFetch<{ executions: SplitExecutionDto[] }>("/splits/executions");
  },
  retryItem(itemId: string) {
    return apiFetch<{ item: { id: string; status: string; retryCount: number } }>(
      `/splits/items/${itemId}/retry`,
      { method: "POST" }
    );
  },
};
