<script setup lang="ts">
import { formatMinorUnits } from "@paysplit/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import {
  Loader2,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Wallet as WalletIcon,
  X,
} from "lucide-vue-next";
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import AppShell from "@/components/AppShell.vue";
import SuccessCheckBadge from "@/components/SuccessCheckBadge.vue";
import { accountsApi } from "@/lib/accounts.api";
import { ApiError } from "@/lib/api";
import { splitsApi, type SplitRuleDto } from "@/lib/splits.api";

const queryClient = useQueryClient();

const showCreateModal = ref(false);
const showRuleCreatedModal = ref(false);
const editingRule = ref<SplitRuleDto | null>(null);
const editRuleName = ref("");
const editAllocationMethod = ref<"FIXED" | "PERCENTAGE">("FIXED");
const editAllocationInput = ref("");
const editPriority = ref(1);
const searchText = ref("");
const statusFilter = ref<"ALL" | "ACTIVE" | "PAUSED">("ALL");
const errorBanner = ref("");
const successBanner = ref("");

// Create rule form
const ruleName = ref("");
const destinationType = ref<"WALLET" | "BENEFICIARY">("WALLET");
const destinationId = ref("");
const allocationMethod = ref<"FIXED" | "PERCENTAGE">("FIXED");
const allocationInput = ref("");
const priority = ref(1);

const salaryQuery = useQuery({
  queryKey: ["salary-account"],
  queryFn: () => accountsApi.getSalaryAccount(),
});

const walletsQuery = useQuery({
  queryKey: ["wallets"],
  queryFn: () => accountsApi.listWallets(),
});

const beneficiariesQuery = useQuery({
  queryKey: ["beneficiaries"],
  queryFn: () => accountsApi.listBeneficiaries(),
});

const rulesQuery = useQuery({
  queryKey: ["split-rules"],
  queryFn: () => splitsApi.listRules(),
});

const executionsQuery = useQuery({
  queryKey: ["split-executions"],
  queryFn: () => splitsApi.listExecutions(),
});

const salaryBalanceMinor = computed(() =>
  Number(salaryQuery.data.value?.salaryAccount?.balanceMinor ?? "0")
);
const wallets = computed(() => walletsQuery.data.value?.wallets ?? []);
const beneficiaries = computed(() => beneficiariesQuery.data.value?.beneficiaries ?? []);
const rules = computed(() => rulesQuery.data.value?.rules ?? []);
const executions = computed(() => executionsQuery.data.value?.executions ?? []);

const baselineMinor = computed(() => (salaryBalanceMinor.value > 0 ? salaryBalanceMinor.value : 85000000));

function computeRuleAmount(r: SplitRuleDto): number {
  if (r.allocationMethod === "FIXED") return Number(r.allocationValue);
  return Math.floor((baselineMinor.value * Number(r.allocationValue)) / 10000);
}

const activeRules = computed(() => rules.value.filter((r) => r.status === "ACTIVE"));

const totalAllocatedMinor = computed(() =>
  activeRules.value.reduce((acc, r) => acc + computeRuleAmount(r), 0)
);

const remainderMinor = computed(() => Math.max(0, baselineMinor.value - totalAllocatedMinor.value));

const allocationPercent = computed(() => {
  if (baselineMinor.value <= 0) return 0;
  return Math.min(100, Math.round((totalAllocatedMinor.value / baselineMinor.value) * 100));
});

const segmentPalette = [
  "#33A7F5",
  "#14B8A6",
  "#0F172A",
  "#1D4ED8",
  "#1E3A8A",
  "#60A5FA",
  "#FF9538",
];

const barSegments = computed(() => {
  const denom = Math.max(baselineMinor.value, totalAllocatedMinor.value, 1);
  return activeRules.value.map((r, idx) => {
    const amt = computeRuleAmount(r);
    return {
      id: r.id,
      label: r.name,
      color: segmentPalette[idx % segmentPalette.length],
      widthPct: Math.max(2, (amt / denom) * 100),
      amountMinor: amt,
    };
  });
});

const filteredRules = computed(() =>
  rules.value.filter((r) => {
    if (statusFilter.value === "ACTIVE" && r.status !== "ACTIVE") return false;
    if (statusFilter.value === "PAUSED" && r.status !== "PAUSED") return false;
    if (searchText.value.trim()) {
      const q = searchText.value.trim().toLowerCase();
      return (
        r.name.toLowerCase().includes(q) ||
        r.destinationLabel.toLowerCase().includes(q)
      );
    }
    return true;
  })
);

function formatNgn(minor: number | string) {
  return formatMinorUnits(Number(minor), "NGN");
}

function formatMethod(r: SplitRuleDto) {
  if (r.allocationMethod === "FIXED") return formatNgn(r.allocationValue);
  return `${(Number(r.allocationValue) / 100).toFixed(Number(r.allocationValue) % 100 === 0 ? 0 : 2)}%`;
}

function formatDate(iso: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(iso));
}

const createRuleMutation = useMutation({
  mutationFn: () => {
    const value =
      allocationMethod.value === "FIXED"
        ? Math.round(Number(allocationInput.value) * 100)
        : Math.round(Number(allocationInput.value) * 100);
    return splitsApi.createRule({
      name: ruleName.value.trim(),
      destinationType: destinationType.value,
      walletId: destinationType.value === "WALLET" ? destinationId.value : undefined,
      beneficiaryId: destinationType.value === "BENEFICIARY" ? destinationId.value : undefined,
      allocationMethod: allocationMethod.value,
      allocationValue: value,
      priority: priority.value,
    });
  },
  onSuccess: () => {
    ruleName.value = "";
    destinationId.value = "";
    allocationInput.value = "";
    priority.value = 1;
    showCreateModal.value = false;
    showRuleCreatedModal.value = true;
    errorBanner.value = "";
    void queryClient.invalidateQueries({ queryKey: ["split-rules"] });
  },
  onError: (err) => {
    errorBanner.value = err instanceof ApiError ? err.message : "Could not create split rule.";
  },
});

const toggleRuleMutation = useMutation({
  mutationFn: (r: SplitRuleDto) =>
    splitsApi.updateRule(r.id, { status: r.status === "ACTIVE" ? "PAUSED" : "ACTIVE" }),
  onSuccess: () => {
    void queryClient.invalidateQueries({ queryKey: ["split-rules"] });
  },
  onError: (err) => {
    errorBanner.value = err instanceof ApiError ? err.message : "Could not update rule.";
  },
});

const deleteRuleMutation = useMutation({
  mutationFn: (id: string) => splitsApi.deleteRule(id),
  onSuccess: () => {
    successBanner.value = "Split rule deleted.";
    void queryClient.invalidateQueries({ queryKey: ["split-rules"] });
  },
  onError: (err) => {
    errorBanner.value = err instanceof ApiError ? err.message : "Could not delete rule.";
  },
});

function openEditRuleModal(r: SplitRuleDto) {
  editingRule.value = r;
  editRuleName.value = r.name;
  editAllocationMethod.value = r.allocationMethod;
  editAllocationInput.value =
    r.allocationMethod === "FIXED"
      ? String(Math.round(Number(r.allocationValue) / 100))
      : String(Number(r.allocationValue) / 100);
  editPriority.value = r.priority;
}

const updateRuleMutation = useMutation({
  mutationFn: () => {
    if (!editingRule.value) throw new Error("No rule selected");
    const numeric = Number(editAllocationInput.value);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      throw new Error("Enter a valid positive allocation value.");
    }
    const value = Math.round(numeric * 100);
    return splitsApi.updateRule(editingRule.value.id, {
      name: editRuleName.value.trim(),
      allocationMethod: editAllocationMethod.value,
      allocationValue: value,
      priority: editPriority.value,
    });
  },
  onSuccess: () => {
    editingRule.value = null;
    errorBanner.value = "";
    successBanner.value = "Split rule updated.";
    void queryClient.invalidateQueries({ queryKey: ["split-rules"] });
  },
  onError: (err) => {
    errorBanner.value = err instanceof ApiError ? err.message : "Could not update split rule.";
  },
});

const retryMutation = useMutation({
  mutationFn: (itemId: string) => splitsApi.retryItem(itemId),
  onSuccess: () => {
    successBanner.value = "Payout retry initiated.";
    void queryClient.invalidateQueries({ queryKey: ["split-executions"] });
  },
  onError: (err) => {
    errorBanner.value = err instanceof ApiError ? err.message : "Retry failed.";
  },
});
</script>

<template>
  <AppShell>
    <div class="space-y-6">
      <!-- Header (exact Figma) -->
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-xl font-semibold text-[#111827]">Split Rules</h1>
          <p class="mt-0.5 text-xs text-[#7C7C7C]">
            <RouterLink to="/dashboard" class="text-[#33A7F5] hover:underline">Dashboard</RouterLink>
            <span class="mx-1.5">/</span>
            <span>Split Rules</span>
          </p>
        </div>

        <div class="flex items-center gap-2.5">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl bg-[#33A7F5] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#2986C4] cursor-pointer"
            @click="showCreateModal = true"
          >
            <Plus class="h-3.5 w-3.5" />
            <span>Add New Rule</span>
          </button>
        </div>
      </div>

      <div
        v-if="errorBanner"
        class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
      >
        {{ errorBanner }}
      </div>
      <div
        v-if="successBanner"
        class="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700"
      >
        {{ successBanner }}
      </div>

      <!-- Figma Soft Blue Salary Baseline & Multi-Segment Progress Card -->
      <section class="rounded-2xl bg-[#F2F7FB] p-6">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p class="text-xs font-medium text-[#5F5F5F]">
              {{ salaryBalanceMinor > 0 ? "Current Salary Balance" : "Monthly Salary Baseline (Preview)" }}
            </p>
            <p class="mt-1 text-3xl font-bold text-[#111827] tabular-nums">
              {{ formatNgn(baselineMinor) }}
            </p>
          </div>
          <div class="flex items-center gap-8">
            <div class="text-right">
              <p class="text-[11px] text-[#7C7C7C]">Total Allocated</p>
              <p class="mt-0.5 text-base font-bold text-[#111827] tabular-nums">
                {{ formatNgn(totalAllocatedMinor) }}
              </p>
            </div>
            <div class="text-right">
              <p class="text-[11px] text-[#7C7C7C]">Spend Account Remainder</p>
              <p class="mt-0.5 text-base font-bold text-[#34C759] tabular-nums">
                {{ formatNgn(remainderMinor) }}
              </p>
            </div>
          </div>
        </div>

        <div class="mt-5">
          <div class="flex items-center justify-between text-xs">
            <span class="font-semibold text-[#111827]">
              Allocation Progress: {{ allocationPercent }}% of Salary
            </span>
            <span class="text-[#7C7C7C] tabular-nums">
              {{ formatNgn(remainderMinor) }} unallocated
            </span>
          </div>

          <!-- Multi-segment stacked bar (exact Figma) -->
          <div class="mt-2.5 flex h-3.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
            <div
              v-for="seg in barSegments"
              :key="seg.id"
              :style="{ width: `${seg.widthPct}%`, backgroundColor: seg.color }"
              :title="`${seg.label}: ${formatNgn(seg.amountMinor)}`"
              class="h-full transition-all"
            />
          </div>

          <!-- Legend -->
          <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#5F5F5F]">
            <span
              v-for="seg in barSegments"
              :key="seg.id"
              class="inline-flex items-center gap-1.5"
            >
              <span class="h-2 w-2 rounded-full" :style="{ backgroundColor: seg.color }" />
              {{ seg.label }}
            </span>
            <span class="inline-flex items-center gap-1.5">
              <span class="h-2 w-2 rounded-full bg-[#CBD5E1]" />
              Spend Balance
            </span>
          </div>
        </div>
      </section>

      <!-- All Salary Rules Card (exact Figma table) -->
      <section class="rounded-2xl border border-[#EBEBEB] bg-white p-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-sm font-semibold text-[#111827]">All Salary Rules</h2>
          <div class="flex flex-wrap items-center gap-2">
            <div class="relative">
              <Search class="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#9A9A9A]" />
              <input
                v-model="searchText"
                type="text"
                placeholder="Search"
                class="w-44 rounded-lg border border-[#E6E6E6] bg-[#FBFBFB] py-1.5 pl-8 pr-3 text-xs text-[#111827] placeholder-[#9A9A9A] focus:border-[#33A7F5] focus:outline-none"
              />
            </div>
            <div class="inline-flex rounded-lg border border-[#EBEBEB] bg-[#F7F7F7] p-0.5 text-[11px]">
              <button
                v-for="tab in ['ALL', 'ACTIVE', 'PAUSED'] as const"
                :key="tab"
                type="button"
                :class="[
                  'rounded-md px-2.5 py-1 font-medium capitalize cursor-pointer',
                  statusFilter === tab
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#7C7C7C] hover:text-[#111827]',
                ]"
                @click="statusFilter = tab"
              >
                {{ tab.toLowerCase() }}
              </button>
            </div>
          </div>
        </div>

        <div v-if="filteredRules.length === 0" class="py-12 text-center">
          <p class="text-sm font-semibold text-[#111827]">No split rules yet</p>
          <p class="mt-1 text-xs text-[#9A9A9A]">
            Add a fixed or percentage rule to automate salary distribution.
          </p>
        </div>

        <div v-else class="mt-4 overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="border-b border-[#F0F0F0] text-[11px] font-medium text-[#9A9A9A]">
                <th class="pb-3 pr-4">Rule Name</th>
                <th class="pb-3 pr-4">Destination</th>
                <th class="pb-3 pr-4">Method</th>
                <th class="pb-3 pr-4">Priority</th>
                <th class="pb-3 pr-4">Date Created</th>
                <th class="pb-3 pr-4">Allocated</th>
                <th class="pb-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#F5F5F5]">
              <tr v-for="r in filteredRules" :key="r.id" class="hover:bg-[#FBFBFB]">
                <td class="py-3.5 pr-4 font-semibold text-[#111827]">
                  <span>{{ r.name }}</span>
                  <span
                    v-if="r.status === 'PAUSED'"
                    class="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-600"
                  >
                    Paused
                  </span>
                </td>
                <td class="py-3.5 pr-4 text-[#5F5F5F]">
                  {{ r.destinationLabel }}
                  <span class="text-[#9A9A9A]">({{ r.destinationType.toLowerCase() }})</span>
                </td>
                <td class="py-3.5 pr-4 font-medium text-[#111827] tabular-nums">
                  {{ formatMethod(r) }}
                </td>
                <td class="py-3.5 pr-4 text-[#7C7C7C]">#{{ r.priority }}</td>
                <td class="py-3.5 pr-4 text-[#7C7C7C]">{{ formatDate(r.createdAt) }}</td>
                <td class="py-3.5 pr-4 font-bold text-[#111827] tabular-nums">
                  {{ formatNgn(computeRuleAmount(r)) }}
                </td>
                <td class="py-3.5 text-right">
                  <div class="inline-flex items-center gap-1">
                    <button
                      type="button"
                      class="rounded-lg p-1.5 text-[#7C7C7C] hover:bg-[#F5F5F5] hover:text-[#111827] cursor-pointer"
                      title="Edit rule"
                      @click="openEditRuleModal(r)"
                    >
                      <Pencil class="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      :disabled="
                        toggleRuleMutation.isPending.value &&
                        toggleRuleMutation.variables.value?.id === r.id
                      "
                      class="rounded-lg p-1.5 text-[#7C7C7C] hover:bg-[#F5F5F5] hover:text-[#111827] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                      :title="r.status === 'ACTIVE' ? 'Pause rule' : 'Resume rule'"
                      @click="toggleRuleMutation.mutate(r)"
                    >
                      <Loader2
                        v-if="
                          toggleRuleMutation.isPending.value &&
                          toggleRuleMutation.variables.value?.id === r.id
                        "
                        class="h-3.5 w-3.5 animate-spin text-[#33A7F5]"
                      />
                      <Pause v-else-if="r.status === 'ACTIVE'" class="h-3.5 w-3.5" />
                      <Play v-else class="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      :disabled="
                        deleteRuleMutation.isPending.value &&
                        deleteRuleMutation.variables.value === r.id
                      "
                      class="inline-flex items-center gap-1 rounded-lg p-1.5 text-[#9A9A9A] hover:bg-rose-50 hover:text-rose-500 disabled:cursor-not-allowed disabled:opacity-70 cursor-pointer"
                      title="Delete rule"
                      @click="deleteRuleMutation.mutate(r.id)"
                    >
                      <Loader2
                        v-if="
                          deleteRuleMutation.isPending.value &&
                          deleteRuleMutation.variables.value === r.id
                        "
                        class="h-3.5 w-3.5 animate-spin text-rose-500"
                      />
                      <Trash2 v-else class="h-3.5 w-3.5" />
                      <span
                        v-if="
                          deleteRuleMutation.isPending.value &&
                          deleteRuleMutation.variables.value === r.id
                        "
                        class="text-[10.5px] font-medium text-rose-500"
                      >
                        Deleting...
                      </span>
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
          <p class="mt-3 text-[11px] text-[#9A9A9A]">
            Showing {{ filteredRules.length }} of {{ rules.length }} rules
          </p>
        </div>
      </section>

      <!-- Execution History -->
      <section v-if="executions.length > 0" class="rounded-2xl border border-[#EBEBEB] bg-white p-5">
        <h2 class="text-sm font-semibold text-[#111827]">Execution History</h2>
        <div class="mt-4 space-y-3">
          <div
            v-for="ex in executions"
            :key="ex.id"
            class="rounded-xl border border-[#F0F0F0] bg-[#FBFBFB] p-4"
          >
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span class="font-semibold text-[#111827]">
                  {{ ex.triggerType === "AUTOMATIC" ? "Automatic Pay-In Split" : "Manual Split Run" }}
                </span>
                <span class="ml-2 text-[#7C7C7C]">{{ formatDate(ex.createdAt) }}</span>
              </div>
              <div class="flex items-center gap-3">
                <span class="font-semibold text-[#111827] tabular-nums">
                  Allocated
                  {{
                    formatNgn(
                      ex.totalAllocatedWalletsMinor + ex.totalTransferredBeneficiariesMinor
                    )
                  }}
                  / {{ formatNgn(ex.salaryAmountMinor) }}
                </span>
                <span
                  :class="[
                    'rounded-full px-2.5 py-0.5 text-[10px] font-semibold',
                    ex.status === 'SUCCESSFUL'
                      ? 'bg-emerald-50 text-[#34C759]'
                      : ex.status === 'FAILED'
                        ? 'bg-rose-50 text-rose-600'
                        : 'bg-amber-50 text-amber-600',
                  ]"
                >
                  {{ ex.status }}
                </span>
              </div>
            </div>

            <div class="mt-3 divide-y divide-[#EFEFEF] text-xs">
              <div
                v-for="item in ex.items"
                :key="item.id"
                class="flex items-center justify-between py-2"
              >
                <span class="text-[#414141]">
                  {{ item.destinationLabel }}
                  <span v-if="item.skipOrFailureReason" class="ml-1 text-rose-500">
                    ({{ item.skipOrFailureReason }})
                  </span>
                </span>
                <div class="flex items-center gap-2.5">
                  <span class="font-semibold text-[#111827] tabular-nums">
                    {{ formatNgn(item.allocatedAmountMinor) }}
                  </span>
                  <span class="rounded-full bg-[#F2F2F2] px-2 py-0.5 text-[10px] text-[#5F5F5F]">
                    {{ item.status }}
                  </span>
                  <button
                    v-if="item.status === 'FAILED' && item.destinationType === 'BENEFICIARY'"
                    type="button"
                    :disabled="
                      retryMutation.isPending.value &&
                      retryMutation.variables.value === item.id
                    "
                    class="inline-flex items-center gap-1 rounded-lg bg-[#EBF6FE] px-2 py-1 text-[10px] font-semibold text-[#1F6493] hover:bg-[#D6EDFD] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                    @click="retryMutation.mutate(item.id)"
                  >
                    <Loader2
                      v-if="
                        retryMutation.isPending.value &&
                        retryMutation.variables.value === item.id
                      "
                      class="h-3 w-3 animate-spin"
                    />
                    <RefreshCw v-else class="h-3 w-3" />
                    {{
                      retryMutation.isPending.value &&
                      retryMutation.variables.value === item.id
                        ? "Retrying..."
                        : "Retry"
                    }}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>

    <!-- Figma Create Split Rule Modal -->
    <div
      v-if="showCreateModal"
      class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-[2px]"
      @click.self="showCreateModal = false"
    >
      <div class="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div class="flex shrink-0 items-start justify-between border-b border-[#F2F4F7] px-6 py-4">
          <div>
            <h3 class="text-base font-semibold text-[#111827]">Create Split Rule</h3>
            <p class="mt-0.5 text-xs text-[#7C7C7C]">
              Configure automatic distribution of incoming salary deposits
            </p>
          </div>
          <button
            type="button"
            class="rounded-lg p-1 text-[#7C7C7C] hover:bg-[#F5F5F5] cursor-pointer"
            @click="showCreateModal = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <form class="flex-1 space-y-4 overflow-y-auto px-6 py-5" @submit.prevent="createRuleMutation.mutate()">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div class="sm:col-span-2">
              <label class="block text-xs font-medium text-[#414141]">Rule Name *</label>
              <input
                v-model="ruleName"
                type="text"
                required
                placeholder="e.g. Emergency Savings"
                class="mt-1.5 w-full rounded-xl border border-[#E1E1E1] px-3 py-2 text-xs text-[#111827] placeholder-[#9A9A9A] focus:border-[#33A7F5] focus:outline-none"
              />
            </div>
            <div>
              <label class="block text-xs font-medium text-[#414141]">Priority</label>
              <select
                v-model.number="priority"
                class="mt-1.5 w-full rounded-xl border border-[#E1E1E1] bg-white px-3 py-2 text-xs text-[#111827] focus:border-[#33A7F5] focus:outline-none"
              >
                <option v-for="p in 10" :key="p" :value="p">{{ p }}</option>
              </select>
            </div>
          </div>

          <!-- Destination Type radio cards (exact Figma) -->
          <div>
            <label class="block text-xs font-medium text-[#414141]">Destination Type *</label>
            <div class="mt-1.5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                :class="[
                  'flex items-center gap-2.5 rounded-xl border p-3 text-left transition-colors cursor-pointer',
                  destinationType === 'WALLET'
                    ? 'border-[#33A7F5] bg-[#EBF6FE]/50'
                    : 'border-[#E6E6E6] hover:bg-[#FBFBFB]',
                ]"
                @click="
                  destinationType = 'WALLET';
                  destinationId = '';
                "
              >
                <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#111827] text-white">
                  <WalletIcon class="h-4 w-4" />
                </span>
                <div>
                  <p class="text-xs font-semibold text-[#111827]">Move to Wallet</p>
                  <p class="text-[10px] text-[#7C7C7C]">Internal savings</p>
                </div>
              </button>

              <button
                type="button"
                :class="[
                  'flex items-center gap-2.5 rounded-xl border p-3 text-left transition-colors cursor-pointer',
                  destinationType === 'BENEFICIARY'
                    ? 'border-[#33A7F5] bg-[#EBF6FE]/50'
                    : 'border-[#E6E6E6] hover:bg-[#FBFBFB]',
                ]"
                @click="
                  destinationType = 'BENEFICIARY';
                  destinationId = '';
                "
              >
                <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F5F5F5] text-[#414141]">
                  <Send class="h-4 w-4" />
                </span>
                <div>
                  <p class="text-xs font-semibold text-[#111827]">Send to Beneficiary</p>
                  <p class="text-[10px] text-[#7C7C7C]">External payout</p>
                </div>
              </button>
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-[#414141]">
              {{ destinationType === "WALLET" ? "Select Wallet *" : "Select Beneficiary *" }}
            </label>
            <select
              v-model="destinationId"
              required
              class="mt-1.5 w-full rounded-xl border border-[#E1E1E1] bg-white px-3 py-2.5 text-xs text-[#111827] focus:border-[#33A7F5] focus:outline-none"
            >
              <option value="" disabled>Choose destination</option>
              <template v-if="destinationType === 'WALLET'">
                <option v-for="w in wallets" :key="w.id" :value="w.id">
                  {{ w.name }} (current bal: {{ formatNgn(w.balanceMinor) }})
                </option>
              </template>
              <template v-else>
                <option v-for="b in beneficiaries" :key="b.id" :value="b.id">
                  {{ b.accountName }} — {{ b.bankName }} ({{ b.accountNumberMasked }})
                </option>
              </template>
            </select>
          </div>

          <!-- Allocation Method & Value -->
          <div>
            <label class="block text-xs font-medium text-[#414141]">Allocation Method &amp; Value *</label>
            <div class="mt-1.5 inline-flex rounded-lg border border-[#EBEBEB] bg-[#F7F7F7] p-0.5 text-[11px]">
              <button
                type="button"
                :class="[
                  'rounded-md px-3 py-1 font-medium cursor-pointer',
                  allocationMethod === 'FIXED'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#7C7C7C]',
                ]"
                @click="allocationMethod = 'FIXED'"
              >
                Fix Amount (₦)
              </button>
              <button
                type="button"
                :class="[
                  'rounded-md px-3 py-1 font-medium cursor-pointer',
                  allocationMethod === 'PERCENTAGE'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#7C7C7C]',
                ]"
                @click="allocationMethod = 'PERCENTAGE'"
              >
                Percentage (%)
              </button>
            </div>
            <input
              v-model="allocationInput"
              type="number"
              required
              min="1"
              :max="allocationMethod === 'PERCENTAGE' ? 100 : undefined"
              step="any"
              :placeholder="allocationMethod === 'FIXED' ? 'e.g. 50000' : 'e.g. 20'"
              class="mt-2 w-full rounded-xl border border-[#E1E1E1] px-3.5 py-2.5 text-sm text-[#111827] placeholder-[#9A9A9A] focus:border-[#33A7F5] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            :disabled="createRuleMutation.isPending.value"
            class="w-full rounded-xl bg-[#33A7F5] py-2.5 text-xs font-semibold text-white hover:bg-[#2986C4] disabled:opacity-60 cursor-pointer"
          >
            {{ createRuleMutation.isPending.value ? "Activating..." : "Activate Split Rule" }}
          </button>
        </form>
      </div>
    </div>

    <!-- Edit Split Rule Modal -->
    <div
      v-if="editingRule"
      class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/45 p-4 backdrop-blur-[6px]"
      @click.self="editingRule = null"
    >
      <div class="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-[24px] bg-white shadow-[0_24px_56px_rgba(16,24,40,0.2)]">
        <div class="flex shrink-0 items-start justify-between border-b border-[#F2F4F7] px-6 py-4">
          <div>
            <h3 class="text-[17px] font-semibold text-[#101828]">Edit Split Rule</h3>
            <p class="mt-0.5 text-[12.5px] text-[#667085]">
              Update rule priority, name, or allocation amount for {{ editingRule.destinationLabel }}.
            </p>
          </div>
          <button
            type="button"
            class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F5F6F8] cursor-pointer"
            @click="editingRule = null"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <form class="flex-1 space-y-4 overflow-y-auto px-6 py-5" @submit.prevent="updateRuleMutation.mutate()">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div class="sm:col-span-2">
              <label class="block text-xs font-medium text-[#414141]">Rule Name *</label>
              <input
                v-model="editRuleName"
                type="text"
                required
                class="mt-1.5 w-full rounded-xl border border-[#E1E1E1] px-3 py-2 text-xs text-[#111827] focus:border-[#33A7F5] focus:outline-none"
              />
            </div>
            <div>
              <label class="block text-xs font-medium text-[#414141]">Priority</label>
              <select
                v-model.number="editPriority"
                class="mt-1.5 w-full rounded-xl border border-[#E1E1E1] bg-white px-3 py-2 text-xs text-[#111827] focus:border-[#33A7F5] focus:outline-none"
              >
                <option v-for="p in 10" :key="p" :value="p">{{ p }}</option>
              </select>
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-[#414141]">Allocation Method &amp; Value</label>
            <div class="mt-1.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                :class="[
                  'rounded-xl border py-2 text-xs font-medium cursor-pointer',
                  editAllocationMethod === 'FIXED'
                    ? 'border-[#33A7F5] bg-[#EBF6FE]/60 text-[#1F6493]'
                    : 'border-[#E1E1E1] text-[#667085]',
                ]"
                @click="editAllocationMethod = 'FIXED'"
              >
                Fixed Amount (₦)
              </button>
              <button
                type="button"
                :class="[
                  'rounded-xl border py-2 text-xs font-medium cursor-pointer',
                  editAllocationMethod === 'PERCENTAGE'
                    ? 'border-[#33A7F5] bg-[#EBF6FE]/60 text-[#1F6493]'
                    : 'border-[#E1E1E1] text-[#667085]',
                ]"
                @click="editAllocationMethod = 'PERCENTAGE'"
              >
                Percentage (%)
              </button>
            </div>
            <input
              v-model="editAllocationInput"
              type="number"
              required
              min="1"
              :max="editAllocationMethod === 'PERCENTAGE' ? 100 : undefined"
              step="any"
              class="mt-2 w-full rounded-xl border border-[#E1E1E1] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#33A7F5] focus:outline-none"
            />
          </div>

          <div class="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              class="inline-flex h-[44px] items-center justify-center rounded-xl border border-[#E4E7EC] text-xs font-semibold text-[#344054] cursor-pointer"
              @click="editingRule = null"
            >
              Cancel
            </button>
            <button
              type="submit"
              :disabled="updateRuleMutation.isPending.value"
              class="inline-flex h-[44px] items-center justify-center gap-2 rounded-xl bg-[#33A7F5] text-xs font-semibold text-white hover:bg-[#2986C4] disabled:opacity-60 cursor-pointer"
            >
              <Loader2 v-if="updateRuleMutation.isPending.value" class="h-4 w-4 animate-spin" />
              <span>Save Changes</span>
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Figma Split Rule Created Confirmation Modal -->
    <div
      v-if="showRuleCreatedModal"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[6px]"
      @click.self="showRuleCreatedModal = false"
    >
      <div class="w-full max-w-[380px] rounded-[24px] bg-white px-6 py-8 text-center shadow-[0_24px_56px_rgba(16,24,40,0.2)]">
        <div class="mx-auto flex justify-center">
          <SuccessCheckBadge />
        </div>
        <h3 class="mt-4 text-[18px] font-semibold text-[#101828]">Split Rule Created</h3>
        <p class="mt-1.5 text-[13px] text-[#667085]">
          Your split rule has been activated and will run automatically on your next payday.
        </p>
        <div class="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            class="inline-flex h-[44px] items-center justify-center rounded-[12px] border border-[#E4E7EC] text-[13.5px] font-medium text-[#344054] hover:bg-[#F9FAFB] cursor-pointer"
            @click="showRuleCreatedModal = false"
          >
            Close
          </button>
          <button
            type="button"
            class="inline-flex h-[44px] items-center justify-center rounded-[12px] bg-[#33A7F5] text-[13.5px] font-medium text-white hover:bg-[#2986C4] cursor-pointer"
            @click="
              showRuleCreatedModal = false;
              showCreateModal = true;
            "
          >
            Add Another
          </button>
        </div>
      </div>
    </div>
  </AppShell>
</template>
