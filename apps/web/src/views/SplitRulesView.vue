<script setup lang="ts">
import { formatMinorUnits, type AllocationMethod } from "@paysplit/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import {
  Calculator,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Split,
  Trash2,
} from "lucide-vue-next";
import { computed, ref } from "vue";
import AppShell from "@/components/AppShell.vue";
import { accountsApi } from "@/lib/accounts.api";
import { ApiError } from "@/lib/api";
import { splitsApi, type SplitPreviewPlanDto, type SplitRuleDto } from "@/lib/splits.api";
import { useAuthStore } from "@/stores/auth.store";

const auth = useAuthStore();
const queryClient = useQueryClient();

const bannerError = ref<string | null>(null);
const bannerSuccess = ref<string | null>(null);

const rulesQuery = useQuery({
  queryKey: ["split-rules"],
  queryFn: () => splitsApi.listRules(),
});

const executionsQuery = useQuery({
  queryKey: ["split-executions"],
  queryFn: () => splitsApi.listExecutions(),
});

const walletsQuery = useQuery({
  queryKey: ["wallets"],
  queryFn: () => accountsApi.listWallets(),
});

const beneficiariesQuery = useQuery({
  queryKey: ["beneficiaries"],
  queryFn: () => accountsApi.listBeneficiaries(),
});

const availableWallets = computed(() =>
  (walletsQuery.data.value?.wallets ?? []).filter((w) => !w.hasSplitRule)
);
const availableBeneficiaries = computed(() =>
  (beneficiariesQuery.data.value?.beneficiaries ?? []).filter((b) => !b.hasSplitRule)
);

// Create rule form
const showForm = ref(false);
const ruleName = ref("");
const destinationType = ref<"WALLET" | "BENEFICIARY">("WALLET");
const walletId = ref("");
const beneficiaryId = ref("");
const allocationMethod = ref<AllocationMethod>("PERCENTAGE");
const allocationInput = ref("10");
const priority = ref(1);

const createRuleMutation = useMutation({
  mutationFn: () => {
    const rawNum = Number(allocationInput.value);
    const allocationValue =
      allocationMethod.value === "PERCENTAGE"
        ? Math.round(rawNum * 100) // % -> basis points
        : Math.round(rawNum * 100); // Naira -> kobo

    return splitsApi.createRule({
      name: ruleName.value,
      destinationType: destinationType.value,
      walletId: destinationType.value === "WALLET" ? walletId.value : undefined,
      beneficiaryId: destinationType.value === "BENEFICIARY" ? beneficiaryId.value : undefined,
      allocationMethod: allocationMethod.value,
      allocationValue,
      priority: priority.value,
      status: "ACTIVE",
    });
  },
  onSuccess: async () => {
    bannerError.value = null;
    bannerSuccess.value = `Split rule "${ruleName.value}" created.`;
    ruleName.value = "";
    walletId.value = "";
    beneficiaryId.value = "";
    showForm.value = false;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["split-rules"] }),
      queryClient.invalidateQueries({ queryKey: ["wallets"] }),
      queryClient.invalidateQueries({ queryKey: ["beneficiaries"] }),
    ]);
  },
  onError: (err) => {
    bannerError.value = err instanceof ApiError ? err.message : "Could not create split rule.";
  },
});

const toggleStatusMutation = useMutation({
  mutationFn: (rule: SplitRuleDto) =>
    splitsApi.updateRule(rule.id, {
      status: rule.status === "ACTIVE" ? "PAUSED" : "ACTIVE",
    }),
  onSuccess: async () => {
    bannerError.value = null;
    await queryClient.invalidateQueries({ queryKey: ["split-rules"] });
  },
  onError: (err) => {
    bannerError.value = err instanceof ApiError ? err.message : "Could not update rule.";
  },
});

const deleteRuleMutation = useMutation({
  mutationFn: (id: string) => splitsApi.deleteRule(id),
  onSuccess: async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["split-rules"] }),
      queryClient.invalidateQueries({ queryKey: ["wallets"] }),
      queryClient.invalidateQueries({ queryKey: ["beneficiaries"] }),
    ]);
  },
  onError: (err) => {
    bannerError.value = err instanceof ApiError ? err.message : "Could not delete rule.";
  },
});

// Dry-run preview
const previewSalaryNaira = ref("600000");
const previewPlan = ref<SplitPreviewPlanDto | null>(null);

const previewMutation = useMutation({
  mutationFn: () => splitsApi.preview(Math.round(Number(previewSalaryNaira.value) * 100)),
  onSuccess: (res) => {
    bannerError.value = null;
    previewPlan.value = res.plan;
  },
  onError: (err) => {
    bannerError.value = err instanceof ApiError ? err.message : "Could not preview split.";
  },
});

// Manual Run Now
const runNowMutation = useMutation({
  mutationFn: () => splitsApi.runNow({}),
  onSuccess: async (res) => {
    bannerError.value = null;
    bannerSuccess.value = `Split ${res.execution.reference} finished with status ${res.execution.status}.`;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["split-executions"] }),
      queryClient.invalidateQueries({ queryKey: ["wallets"] }),
      queryClient.invalidateQueries({ queryKey: ["salary-account"] }),
    ]);
  },
  onError: (err) => {
    bannerError.value = err instanceof ApiError ? err.message : "Could not run split.";
  },
});

const retryItemMutation = useMutation({
  mutationFn: (itemId: string) => splitsApi.retryItem(itemId),
  onSuccess: async () => {
    bannerError.value = null;
    bannerSuccess.value = "Retry initiated for failed transfer.";
    await queryClient.invalidateQueries({ queryKey: ["split-executions"] });
  },
  onError: (err) => {
    bannerError.value = err instanceof ApiError ? err.message : "Retry failed.";
  },
});

function formatRuleValue(rule: { allocationMethod: AllocationMethod; allocationValue: number }) {
  if (rule.allocationMethod === "PERCENTAGE") {
    return `${(rule.allocationValue / 100).toFixed(2).replace(/\.00$/, "")}%`;
  }
  return formatMinorUnits(rule.allocationValue);
}
</script>

<template>
  <AppShell>
    <div class="space-y-6">
      <div
        v-if="bannerError"
        role="alert"
        class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
      >
        {{ bannerError }}
      </div>
      <div
        v-if="bannerSuccess"
        class="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
      >
        {{ bannerSuccess }}
      </div>

      <!-- Header & Run Now -->
      <section class="rounded-2xl bg-[#071B34] p-6 text-white shadow-sm">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p class="text-xs font-medium uppercase tracking-wider text-sky-300">
              Automated Pay-Cycle Routing
            </p>
            <h1 class="mt-1 text-2xl font-bold">Split Rules</h1>
            <p class="mt-1 text-sm text-slate-300">
              Rules run in priority order (1 = highest). Percentages use your original confirmed
              salary; insufficient-fund rules are skipped, never partially paid.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20 cursor-pointer"
              @click="showForm = !showForm"
            >
              <Plus class="h-4 w-4" />
              <span>New Rule</span>
            </button>
            <button
              type="button"
              :disabled="!auth.isKycApproved || runNowMutation.isPending.value"
              class="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-400 disabled:opacity-50 cursor-pointer"
              @click="runNowMutation.mutate()"
            >
              <Play class="h-4 w-4" />
              <span>{{ runNowMutation.isPending.value ? "Running..." : "Run Split Now" }}</span>
            </button>
          </div>
        </div>
      </section>

      <!-- Create Split Rule Form -->
      <form
        v-if="showForm"
        class="grid gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:grid-cols-2 lg:grid-cols-3"
        @submit.prevent="createRuleMutation.mutate()"
      >
        <div>
          <label class="block text-xs font-medium text-slate-700">Rule Name</label>
          <input
            v-model="ruleName"
            required
            placeholder="e.g. Monthly Savings, Mum Support"
            class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Destination Type</label>
          <select
            v-model="destinationType"
            class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="WALLET">Savings Wallet</option>
            <option value="BENEFICIARY">External Beneficiary</option>
          </select>
        </div>
        <div v-if="destinationType === 'WALLET'">
          <label class="block text-xs font-medium text-slate-700">Select Wallet</label>
          <select
            v-model="walletId"
            required
            class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="" disabled>Choose wallet</option>
            <option v-for="w in availableWallets" :key="w.id" :value="w.id">
              {{ w.name }} ({{ w.category }})
            </option>
          </select>
        </div>
        <div v-else>
          <label class="block text-xs font-medium text-slate-700">Select Beneficiary</label>
          <select
            v-model="beneficiaryId"
            required
            class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="" disabled>Choose beneficiary</option>
            <option v-for="b in availableBeneficiaries" :key="b.id" :value="b.id">
              {{ b.name }} — {{ b.bankName }} ({{ b.accountNumberMasked }})
            </option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Allocation Method</label>
          <select
            v-model="allocationMethod"
            class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="PERCENTAGE">Percentage of Salary (%)</option>
            <option value="FIXED">Fixed Amount (NGN)</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">
            {{ allocationMethod === "PERCENTAGE" ? "Percentage (e.g. 10)" : "Amount in NGN (e.g. 100000)" }}
          </label>
          <input
            v-model="allocationInput"
            type="number"
            min="0.01"
            :max="allocationMethod === 'PERCENTAGE' ? 100 : undefined"
            step="any"
            required
            class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Priority (1 highest – 10 lowest)</label>
          <input
            v-model.number="priority"
            type="number"
            min="1"
            max="10"
            required
            class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div class="sm:col-span-2 lg:col-span-3 flex justify-end gap-2">
          <button
            type="button"
            class="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 cursor-pointer"
            @click="showForm = false"
          >
            Cancel
          </button>
          <button
            type="submit"
            :disabled="createRuleMutation.isPending.value"
            class="rounded-lg bg-sky-500 px-4 py-1.5 text-sm font-semibold text-white hover:bg-sky-600 cursor-pointer"
          >
            {{ createRuleMutation.isPending.value ? "Saving..." : "Save Rule" }}
          </button>
        </div>
      </form>

      <!-- Active Rules List -->
      <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 class="text-lg font-semibold text-slate-900">Configured Rules</h2>

        <div
          v-if="!rulesQuery.data.value?.rules.length"
          class="mt-4 rounded-xl border border-dashed border-slate-200 p-8 text-center"
        >
          <Split class="mx-auto h-8 w-8 text-slate-400" />
          <p class="mt-2 text-sm font-medium text-slate-700">No split rules yet</p>
          <p class="mt-1 text-xs text-slate-500">
            Create wallets or beneficiaries first, then add fixed or percentage rules here.
          </p>
        </div>

        <ul v-else class="mt-4 divide-y divide-slate-100">
          <li
            v-for="rule in rulesQuery.data.value.rules"
            :key="rule.id"
            class="flex flex-wrap items-center justify-between gap-3 py-3.5"
          >
            <div class="flex items-center gap-3">
              <span
                class="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-700"
              >
                P{{ rule.priority }}
              </span>
              <div>
                <div class="flex items-center gap-2">
                  <p class="text-sm font-semibold text-slate-900">{{ rule.name }}</p>
                  <span
                    class="rounded-full px-2 py-0.5 text-[11px] font-medium"
                    :class="
                      rule.status === 'ACTIVE'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700'
                    "
                  >
                    {{ rule.status }}
                  </span>
                </div>
                <p class="text-xs text-slate-500">
                  {{ rule.destinationType }} · {{ rule.destinationLabel }}
                </p>
              </div>
            </div>

            <div class="flex items-center gap-3">
              <span class="font-mono text-sm font-semibold text-slate-900">
                {{ formatRuleValue(rule) }}
              </span>
              <button
                type="button"
                class="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
                :title="rule.status === 'ACTIVE' ? 'Pause rule' : 'Activate rule'"
                @click="toggleStatusMutation.mutate(rule)"
              >
                <Pause v-if="rule.status === 'ACTIVE'" class="h-4 w-4" />
                <Play v-else class="h-4 w-4" />
              </button>
              <button
                type="button"
                class="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                title="Delete rule"
                @click="deleteRuleMutation.mutate(rule.id)"
              >
                <Trash2 class="h-4 w-4" />
              </button>
            </div>
          </li>
        </ul>
      </section>

      <!-- Dry-Run Simulator -->
      <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div class="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 class="text-lg font-semibold text-slate-900">Dry-Run Split Simulator</h2>
            <p class="text-sm text-slate-500">
              Preview exactly how your next salary deposit will be allocated before any money moves.
            </p>
          </div>
          <form class="flex items-center gap-2" @submit.prevent="previewMutation.mutate()">
            <input
              v-model="previewSalaryNaira"
              type="number"
              min="1"
              step="any"
              class="w-40 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Salary in NGN"
            />
            <button
              type="submit"
              :disabled="previewMutation.isPending.value"
              class="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              <Calculator class="h-4 w-4" />
              <span>Preview</span>
            </button>
          </form>
        </div>

        <div v-if="previewPlan" class="mt-4 space-y-3">
          <div class="grid gap-3 sm:grid-cols-3">
            <div class="rounded-xl bg-slate-50 p-3">
              <p class="text-xs text-slate-500">To Wallets</p>
              <p class="text-lg font-bold text-slate-900">
                {{ formatMinorUnits(previewPlan.totalAllocatedWalletsMinor) }}
              </p>
            </div>
            <div class="rounded-xl bg-slate-50 p-3">
              <p class="text-xs text-slate-500">To Beneficiaries</p>
              <p class="text-lg font-bold text-slate-900">
                {{ formatMinorUnits(previewPlan.totalAllocatedBeneficiariesMinor) }}
              </p>
            </div>
            <div class="rounded-xl bg-sky-50 p-3">
              <p class="text-xs text-sky-700">Remaining in Salary Account</p>
              <p class="text-lg font-bold text-sky-900">
                {{ formatMinorUnits(previewPlan.remainingSalaryMinor) }}
              </p>
            </div>
          </div>

          <ul class="divide-y divide-slate-100 rounded-xl border border-slate-200 px-4">
            <li
              v-for="item in previewPlan.items"
              :key="item.ruleId"
              class="flex items-center justify-between py-2.5 text-sm"
            >
              <div>
                <span class="font-medium text-slate-900">P{{ item.priority }} · {{ item.ruleName }}</span>
                <span class="ml-2 text-xs text-slate-500">{{ item.destinationLabel }}</span>
              </div>
              <div class="text-right">
                <span
                  v-if="item.skipped"
                  class="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700"
                >
                  Skipped (insufficient funds)
                </span>
                <span v-else class="font-mono font-semibold text-emerald-700">
                  {{ formatMinorUnits(item.allocatedAmountMinor) }}
                </span>
              </div>
            </li>
          </ul>
        </div>
      </section>

      <!-- Past Executions -->
      <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 class="text-lg font-semibold text-slate-900">Recent Split Runs</h2>
        <p v-if="!executionsQuery.data.value?.executions.length" class="mt-3 text-sm text-slate-500">
          No split executions yet.
        </p>
        <div v-else class="mt-4 space-y-4">
          <div
            v-for="exec in executionsQuery.data.value.executions"
            :key="exec.id"
            class="rounded-xl border border-slate-200 p-4"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p class="font-mono text-sm font-semibold text-slate-900">{{ exec.reference }}</p>
                <p class="text-xs text-slate-500">
                  {{ exec.triggerType }} · {{ new Date(exec.createdAt).toLocaleString() }}
                </p>
              </div>
              <div class="flex items-center gap-3">
                <span class="text-sm font-semibold text-slate-900">
                  {{ formatMinorUnits(exec.salaryAmountMinor) }}
                </span>
                <span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                  {{ exec.status }}
                </span>
              </div>
            </div>

            <ul class="mt-3 divide-y divide-slate-100 border-t border-slate-100 pt-2">
              <li
                v-for="item in exec.items"
                :key="item.id"
                class="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
              >
                <div>
                  <span class="font-medium text-slate-800">{{ item.ruleName }}</span>
                  <span class="ml-1.5 text-slate-500">→ {{ item.destinationLabel }}</span>
                  <p v-if="item.skipOrFailureReason" class="text-rose-600">
                    {{ item.skipOrFailureReason }}
                  </p>
                </div>
                <div class="flex items-center gap-2">
                  <span class="font-mono font-semibold text-slate-900">
                    {{ formatMinorUnits(item.allocatedAmountMinor || item.requestedAmountMinor) }}
                  </span>
                  <span class="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium">
                    {{ item.status }}
                  </span>
                  <button
                    v-if="item.status === 'FAILED' && item.destinationType === 'BENEFICIARY'"
                    type="button"
                    class="inline-flex items-center gap-1 rounded-md bg-sky-500 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-sky-600 cursor-pointer"
                    @click="retryItemMutation.mutate(item.id)"
                  >
                    <RefreshCw class="h-3 w-3" />
                    <span>Retry</span>
                  </button>
                </div>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  </AppShell>
</template>
