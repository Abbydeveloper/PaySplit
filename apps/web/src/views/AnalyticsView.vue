<script setup lang="ts">
import { formatMinorUnits } from "@paysplit/shared";
import { useQuery } from "@tanstack/vue-query";
import { ChevronDown, ChevronRight, Download } from "lucide-vue-next";
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import AppShell from "@/components/AppShell.vue";
import { accountsApi } from "@/lib/accounts.api";
import { activityApi } from "@/lib/activity.api";
import { splitsApi } from "@/lib/splits.api";

const txQuery = useQuery({
  queryKey: ["transactions", "analytics"],
  queryFn: () => activityApi.listTransactions({ limit: 200 }),
});

const walletsQuery = useQuery({
  queryKey: ["wallets"],
  queryFn: () => accountsApi.listWallets(),
});

const salaryQuery = useQuery({
  queryKey: ["salary-account"],
  queryFn: () => accountsApi.getSalaryAccount(),
});

const rulesQuery = useQuery({
  queryKey: ["split-rules"],
  queryFn: () => splitsApi.listRules(),
});

const transactions = computed(() => txQuery.data.value?.transactions ?? []);
const wallets = computed(() => walletsQuery.data.value?.wallets ?? []);
const rules = computed(() => rulesQuery.data.value?.rules ?? []);
const salaryAccount = computed(() => salaryQuery.data.value?.salaryAccount ?? null);

// Period filter
const periodRange = ref<"6M" | "9M" | "3M">("9M");
const periodDropdownOpen = ref(false);
const periodLabels: Record<"6M" | "9M" | "3M", string> = {
  "3M": "Last 3 Months",
  "6M": "Last 6 Months",
  "9M": "Last 9 Months",
};

// Core KPI metrics
const incomingTxs = computed(() =>
  transactions.value.filter((t) => t.type === "SALARY_IN" && t.status === "SUCCESS")
);

const totalConfirmedInflowMinor = computed(() =>
  incomingTxs.value.reduce((sum, t) => sum + Number(t.amountMinor), 0)
);

const walletAllocTxs = computed(() =>
  transactions.value.filter((t) => t.type === "WALLET_ALLOCATION" && t.status === "SUCCESS")
);

const beneficiaryTxs = computed(() =>
  transactions.value.filter((t) => t.type === "BENEFICIARY_TRANSFER" && t.status === "SUCCESS")
);

const totalSavingsVaultsMinor = computed(() =>
  walletAllocTxs.value.reduce((sum, t) => sum + Number(t.amountMinor), 0)
);

const totalTransfersBillsMinor = computed(() =>
  beneficiaryTxs.value.reduce((sum, t) => sum + Number(t.amountMinor), 0)
);

const totalFundsDistributedMinor = computed(
  () => totalSavingsVaultsMinor.value + totalTransfersBillsMinor.value
);

const distributionRatioPct = computed(() => {
  if (totalConfirmedInflowMinor.value <= 0) return 0;
  return Math.min(
    100,
    Math.round((totalFundsDistributedMinor.value / totalConfirmedInflowMinor.value) * 100)
  );
});

const splitExecutionTxs = computed(() =>
  transactions.value.filter(
    (t) => t.type === "WALLET_ALLOCATION" || t.type === "BENEFICIARY_TRANSFER"
  )
);

const settledExecutionsCount = computed(
  () => splitExecutionTxs.value.filter((t) => t.status === "SUCCESS").length
);

const failedOrHeldCount = computed(
  () =>
    splitExecutionTxs.value.filter((t) => t.status === "FAILED" || t.status === "PENDING").length
);

const ruleExecutionSuccessPct = computed(() => {
  const total = splitExecutionTxs.value.length;
  if (total === 0) return 100;
  return Math.round((settledExecutionsCount.value / total) * 100);
});

const activeRulesCount = computed(
  () => rules.value.filter((r) => r.status === "ACTIVE").length
);

const walletsWithTargets = computed(() =>
  wallets.value.filter((w) => Number(w.targetAmountMinor ?? 0) > 0)
);

const targetsMetCount = computed(() => {
  if (walletsWithTargets.value.length > 0) {
    return walletsWithTargets.value.filter(
      (w) => Number(w.balanceMinor) >= Number(w.targetAmountMinor ?? 0)
    ).length;
  }
  return activeRulesCount.value > 0 && settledExecutionsCount.value > 0
    ? Math.min(activeRulesCount.value, settledExecutionsCount.value)
    : 0;
});

const targetDenominator = computed(() =>
  walletsWithTargets.value.length > 0
    ? walletsWithTargets.value.length
    : Math.max(activeRulesCount.value, 1)
);

const monthlyTargetAttainmentPct = computed(() => {
  if (walletsWithTargets.value.length === 0 && activeRulesCount.value === 0) return 0;
  return Math.min(100, Math.round((targetsMetCount.value / targetDenominator.value) * 100));
});

// Spend Account Remainder for Salary Partition Donut
const spendRemainderMinor = computed(() => {
  if (salaryAccount.value) return Number(salaryAccount.value.balanceMinor);
  return Math.max(0, totalConfirmedInflowMinor.value - totalFundsDistributedMinor.value);
});

const leftForLivingPct = computed(() => {
  const base =
    totalConfirmedInflowMinor.value > 0
      ? totalConfirmedInflowMinor.value
      : totalFundsDistributedMinor.value + spendRemainderMinor.value;
  if (base <= 0) return 0;
  return Math.min(100, Math.round((spendRemainderMinor.value / base) * 100));
});

// Donut arc math (radius = 66, circumference = 2 * pi * 66 ≈ 414.69)
const DONUT_CIRC = 2 * Math.PI * 66;
const donutArcs = computed(() => {
  const savings = totalSavingsVaultsMinor.value;
  const transfers = totalTransfersBillsMinor.value;
  const total = savings + transfers;
  if (total <= 0) {
    return {
      savingsLen: DONUT_CIRC * 0.44,
      transfersLen: DONUT_CIRC * 0.34,
      transfersOffset: -(DONUT_CIRC * 0.48),
    };
  }
  const gap = 14;
  const usable = DONUT_CIRC - gap * 2;
  const savingsLen = Math.max(18, usable * (savings / total));
  const transfersLen = Math.max(18, usable * (transfers / total));
  return {
    savingsLen,
    transfersLen,
    transfersOffset: -(savingsLen + gap),
  };
});

// Diverging Cash Flow Chart buckets (above 0 = Savings Vaults, below 0 = Transfers & Bills)
interface MonthBucket {
  key: string;
  label: string;
  fullDate: string;
  savingsMinor: number;
  transfersMinor: number;
}

const monthlyBuckets = computed<MonthBucket[]>(() => {
  const count = periodRange.value === "3M" ? 3 : periodRange.value === "6M" ? 6 : 9;
  const now = new Date();
  const buckets: MonthBucket[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const shortMonth = d.toLocaleDateString("en-US", { month: "short" });
    const shortYear = String(d.getFullYear()).slice(-2);
    buckets.push({
      key,
      label: `${shortMonth} ${shortYear}`,
      fullDate: d.toLocaleDateString("en-US", { month: "long", year: "numeric" }),
      savingsMinor: 0,
      transfersMinor: 0,
    });
  }

  const byKey = new Map(buckets.map((b) => [b.key, b]));
  for (const t of transactions.value) {
    if (t.status !== "SUCCESS") continue;
    const dt = new Date(t.createdAt);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
    const bucket = byKey.get(key);
    if (!bucket) continue;
    if (t.type === "WALLET_ALLOCATION") bucket.savingsMinor += Number(t.amountMinor);
    if (t.type === "BENEFICIARY_TRANSFER") bucket.transfersMinor += Number(t.amountMinor);
  }
  return buckets;
});

const maxBucketMinor = computed(() => {
  let maxVal = 0;
  for (const b of monthlyBuckets.value) {
    if (b.savingsMinor > maxVal) maxVal = b.savingsMinor;
    if (b.transfersMinor > maxVal) maxVal = b.transfersMinor;
  }
  return maxVal > 0 ? maxVal : 10000000; // default ₦100k scale when empty
});

const activeBucketIndex = ref<number | null>(null);

const selectedBucketIndex = computed(() => {
  if (activeBucketIndex.value !== null && activeBucketIndex.value < monthlyBuckets.value.length) {
    return activeBucketIndex.value;
  }
  // Default highlight the latest month that has activity, or the last month
  for (let i = monthlyBuckets.value.length - 1; i >= 0; i--) {
    const b = monthlyBuckets.value[i];
    if (b && (b.savingsMinor > 0 || b.transfersMinor > 0)) return i;
  }
  return Math.max(0, monthlyBuckets.value.length - 1);
});

const selectedBucket = computed(() => monthlyBuckets.value[selectedBucketIndex.value] ?? null);

function barHeightPct(minor: number) {
  if (minor <= 0) return 4;
  return Math.max(12, Math.min(96, Math.round((minor / maxBucketMinor.value) * 92)));
}

function formatCompactAxis(minor: number) {
  const naira = minor / 100;
  if (naira >= 1_000_000) return `₦${(naira / 1_000_000).toFixed(1)}M`;
  if (naira >= 1_000) return `₦${Math.round(naira / 1_000)}k`;
  return `₦${Math.round(naira)}`;
}

// Per-destination breakdown table
const destinationBreakdown = computed(() => {
  const map = new Map<string, { label: string; type: string; totalMinor: number; count: number }>();
  for (const t of transactions.value) {
    if (t.status !== "SUCCESS") continue;
    if (t.type !== "WALLET_ALLOCATION" && t.type !== "BENEFICIARY_TRANSFER") continue;
    const key = `${t.type}:${t.destinationLabel}`;
    const existing = map.get(key) ?? {
      label: t.destinationLabel,
      type: t.type === "WALLET_ALLOCATION" ? "Savings Vault" : "Beneficiary",
      totalMinor: 0,
      count: 0,
    };
    existing.totalMinor += Number(t.amountMinor);
    existing.count += 1;
    map.set(key, existing);
  }
  return Array.from(map.values()).sort((a, b) => b.totalMinor - a.totalMinor);
});

function formatNgn(minor: number | string) {
  return formatMinorUnits(Number(minor), "NGN");
}
</script>

<template>
  <AppShell>
    <div class="space-y-6">
      <!-- Page Header (Exact Figma Layout) -->
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-[22px] font-semibold tracking-tight text-[#111827]">Analytics</h1>
          <p class="mt-1 text-[12px] text-[#8A94A6]">
            <RouterLink to="/dashboard" class="font-medium text-[#33A7F5] hover:underline">
              Dashboard
            </RouterLink>
            <span class="mx-1.5 text-[#CBD5E1]">/</span>
            <span class="text-[#6B7280]">Analytics</span>
          </p>
        </div>

        <button
          type="button"
          class="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 py-2.5 text-[13px] font-medium text-[#374151] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:bg-[#F9FAFB]"
          @click="activityApi.downloadStatementPdf()"
        >
          <Download class="h-4 w-4 text-[#6B7280]" />
          <span>Export</span>
        </button>
      </div>

      <!-- Top 4 KPI Summary Cards (Matches Figma 4-Column Row) -->
      <section class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <!-- 1. Total Confirmed Inflow -->
        <RouterLink
          to="/transactions"
          class="group rounded-2xl border border-[#EBEBEB] bg-white p-5 transition-all hover:border-[#33A7F5]/40 hover:shadow-[0_6px_20px_rgba(15,23,42,0.04)]"
        >
          <div class="flex items-center justify-between">
            <p class="text-[13px] font-medium text-[#6B7280]">Total Confirmed Inflow</p>
            <ChevronRight class="h-4 w-4 text-[#9CA3AF] transition-transform group-hover:translate-x-0.5" />
          </div>
          <p class="mt-3 text-[26px] font-bold tracking-tight text-[#111827] tabular-nums">
            {{ formatNgn(totalConfirmedInflowMinor) }}
          </p>
          <div class="mt-3 flex items-center justify-between gap-2 text-[11px]">
            <span class="text-[#8A94A6]">
              From {{ incomingTxs.length }} incoming payment{{ incomingTxs.length === 1 ? "" : "s" }}
            </span>
            <span class="font-semibold text-[#16A34A]">100% Settled</span>
          </div>
        </RouterLink>

        <!-- 2. Total Funds Distributed -->
        <RouterLink
          to="/transactions"
          class="group rounded-2xl border border-[#EBEBEB] bg-white p-5 transition-all hover:border-[#33A7F5]/40 hover:shadow-[0_6px_20px_rgba(15,23,42,0.04)]"
        >
          <div class="flex items-center justify-between">
            <p class="text-[13px] font-medium text-[#6B7280]">Total Funds Distributed</p>
            <ChevronRight class="h-4 w-4 text-[#9CA3AF] transition-transform group-hover:translate-x-0.5" />
          </div>
          <p class="mt-3 text-[26px] font-bold tracking-tight text-[#111827] tabular-nums">
            {{ formatNgn(totalFundsDistributedMinor) }}
          </p>
          <div class="mt-3 flex items-center justify-between gap-2 text-[11px]">
            <span class="text-[#8A94A6]">Automated across all rules</span>
            <span class="font-semibold text-[#33A7F5]">{{ distributionRatioPct }}% ratio</span>
          </div>
        </RouterLink>

        <!-- 3. Rule Execution Success -->
        <RouterLink
          to="/splits"
          class="group rounded-2xl border border-[#EBEBEB] bg-white p-5 transition-all hover:border-[#33A7F5]/40 hover:shadow-[0_6px_20px_rgba(15,23,42,0.04)]"
        >
          <div class="flex items-center justify-between">
            <p class="text-[13px] font-medium text-[#6B7280]">Rule Execution Success</p>
            <ChevronRight class="h-4 w-4 text-[#9CA3AF] transition-transform group-hover:translate-x-0.5" />
          </div>
          <p class="mt-3 text-[26px] font-bold tracking-tight text-[#111827] tabular-nums">
            {{ ruleExecutionSuccessPct }}%
          </p>
          <div class="mt-3 flex items-center justify-between gap-2 text-[11px]">
            <span class="text-[#8A94A6]">{{ failedOrHeldCount }} held • 0 condition skips</span>
            <span class="font-semibold text-[#16A34A]">{{ settledExecutionsCount }} Settled</span>
          </div>
        </RouterLink>

        <!-- 4. Monthly Target Attainment -->
        <RouterLink
          to="/destinations"
          class="group rounded-2xl border border-[#EBEBEB] bg-white p-5 transition-all hover:border-[#33A7F5]/40 hover:shadow-[0_6px_20px_rgba(15,23,42,0.04)]"
        >
          <div class="flex items-center justify-between">
            <p class="text-[13px] font-medium text-[#6B7280]">Monthly Target Attainment</p>
            <ChevronRight class="h-4 w-4 text-[#9CA3AF] transition-transform group-hover:translate-x-0.5" />
          </div>
          <p class="mt-3 text-[26px] font-bold tracking-tight text-[#111827] tabular-nums">
            {{ monthlyTargetAttainmentPct }}%
          </p>
          <div class="mt-3 flex items-center justify-between gap-2 text-[11px]">
            <span class="text-[#8A94A6]">{{ activeRulesCount }} active monthly rules</span>
            <span class="font-semibold text-[#33A7F5]">
              {{ targetsMetCount }} of {{ targetDenominator }} Met
            </span>
          </div>
        </RouterLink>
      </section>

      <!-- Main Analytics Row: Diverging Cash Flow Chart (8 cols) + Salary Partition Donut (4 cols) -->
      <section class="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <!-- Left: Salary Allocation & Split Cash Flow -->
        <div class="rounded-2xl border border-[#EBEBEB] bg-white p-6 lg:col-span-8">
          <div class="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 class="text-[14px] font-semibold text-[#111827]">
                Salary Allocation &amp; Split Cash Flow
              </h2>
              <div class="mt-1.5 flex items-baseline gap-2.5">
                <span class="text-[26px] font-bold tracking-tight text-[#111827] tabular-nums">
                  {{ formatNgn(totalConfirmedInflowMinor) }}
                </span>
                <span class="text-[12px] font-medium text-[#16A34A]">
                  {{ distributionRatioPct }}% allocated
                </span>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-4">
              <div class="flex items-center gap-4 text-[12px] text-[#6B7280]">
                <span class="inline-flex items-center gap-1.5">
                  <span class="h-2 w-2 rounded-full bg-[#33A7F5]" />
                  <span>Savings Vaults</span>
                </span>
                <span class="inline-flex items-center gap-1.5">
                  <span class="h-2 w-2 rounded-full bg-[#4B5563]" />
                  <span>Transfers &amp; Bills</span>
                </span>
              </div>

              <!-- Period Dropdown -->
              <div class="relative">
                <button
                  type="button"
                  class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1.5 text-[12px] font-medium text-[#374151] hover:bg-[#F3F4F6]"
                  @click="periodDropdownOpen = !periodDropdownOpen"
                >
                  <span>{{ periodLabels[periodRange] }}</span>
                  <ChevronDown class="h-3.5 w-3.5 text-[#6B7280]" />
                </button>
                <div
                  v-if="periodDropdownOpen"
                  class="absolute right-0 z-20 mt-1.5 w-40 rounded-xl border border-[#EBEBEB] bg-white p-1.5 shadow-lg"
                >
                  <button
                    v-for="(label, key) in periodLabels"
                    :key="key"
                    type="button"
                    class="flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-left text-[12px] font-medium transition-colors"
                    :class="
                      periodRange === key
                        ? 'bg-[#EBF6FE] text-[#1465A3]'
                        : 'text-[#374151] hover:bg-[#F9FAFB]'
                    "
                    @click="
                      periodRange = key as '3M' | '6M' | '9M';
                      activeBucketIndex = null;
                      periodDropdownOpen = false;
                    "
                  >
                    <span>{{ label }}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- Diverging Bar Chart -->
          <div class="relative mt-7 flex gap-3">
            <!-- Y-Axis Labels -->
            <div class="flex h-[240px] w-12 shrink-0 flex-col justify-between text-right text-[11px] text-[#9CA3AF] tabular-nums">
              <span>+{{ formatCompactAxis(maxBucketMinor) }}</span>
              <span>+{{ formatCompactAxis(maxBucketMinor / 2) }}</span>
              <span class="font-medium text-[#6B7280]">₦0</span>
              <span>-{{ formatCompactAxis(maxBucketMinor / 2) }}</span>
              <span>-{{ formatCompactAxis(maxBucketMinor) }}</span>
            </div>

            <!-- Plot Area -->
            <div class="relative flex-1">
              <!-- Dashed Zero Baseline -->
              <div
                aria-hidden="true"
                class="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-[#CBD5E1]"
              />

              <!-- Active Month Tooltip -->
              <div
                v-if="selectedBucket"
                class="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EBEBEB] bg-[#F9FAFB] px-3.5 py-2 text-[12px] sm:inline-flex sm:gap-5"
              >
                <span class="font-semibold text-[#111827]">{{ selectedBucket.fullDate }}</span>
                <span class="inline-flex items-center gap-1.5 font-semibold text-[#33A7F5] tabular-nums">
                  <span class="h-2 w-2 rounded-full bg-[#33A7F5]" />
                  +{{ formatNgn(selectedBucket.savingsMinor) }}
                </span>
                <span class="inline-flex items-center gap-1.5 font-semibold text-[#374151] tabular-nums">
                  <span class="h-2 w-2 rounded-full bg-[#4B5563]" />
                  -{{ formatNgn(selectedBucket.transfersMinor) }}
                </span>
              </div>

              <!-- Columns -->
              <div class="grid h-[240px] items-stretch gap-2" :style="{ gridTemplateColumns: `repeat(${monthlyBuckets.length}, minmax(0, 1fr))` }">
                <button
                  v-for="(bucket, idx) in monthlyBuckets"
                  :key="bucket.key"
                  type="button"
                  class="group relative flex h-full cursor-pointer flex-col items-center focus:outline-none"
                  @mouseenter="activeBucketIndex = idx"
                  @click="activeBucketIndex = idx"
                >
                  <!-- Top half: Savings Vaults (positive) -->
                  <div class="flex h-1/2 w-full items-end justify-center pb-0.5">
                    <div
                      class="w-full max-w-[34px] rounded-t-xl transition-all duration-200"
                      :class="
                        selectedBucketIndex === idx
                          ? 'bg-[#33A7F5] shadow-[0_-4px_14px_rgba(51,167,245,0.3)]'
                          : bucket.savingsMinor > 0
                            ? 'bg-[#CBE7FC] group-hover:bg-[#7BC7FA]'
                            : 'bg-[#F1F5F9]'
                      "
                      :style="{ height: `${barHeightPct(bucket.savingsMinor)}%` }"
                    />
                  </div>
                  <!-- Bottom half: Transfers & Bills (negative) -->
                  <div class="flex h-1/2 w-full items-start justify-center pt-0.5">
                    <div
                      class="w-full max-w-[34px] rounded-b-xl transition-all duration-200"
                      :class="
                        selectedBucketIndex === idx
                          ? 'bg-[#4B5563]'
                          : bucket.transfersMinor > 0
                            ? 'bg-[#CBD5E1] group-hover:bg-[#94A3B8]'
                            : 'bg-[#F1F5F9]'
                      "
                      :style="{ height: `${barHeightPct(bucket.transfersMinor)}%` }"
                    />
                  </div>
                </button>
              </div>

              <!-- X-Axis Month Labels -->
              <div
                class="mt-3 grid gap-2 text-center text-[11px]"
                :style="{ gridTemplateColumns: `repeat(${monthlyBuckets.length}, minmax(0, 1fr))` }"
              >
                <span
                  v-for="(bucket, idx) in monthlyBuckets"
                  :key="bucket.key"
                  :class="
                    selectedBucketIndex === idx
                      ? 'font-semibold text-[#111827]'
                      : 'text-[#9CA3AF]'
                  "
                >
                  {{ bucket.label }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- Right: Salary Partition Donut Card (Exact Figma Layout) -->
        <div class="flex flex-col justify-between rounded-2xl border border-[#EBEBEB] bg-white p-6 lg:col-span-4">
          <div class="flex items-center justify-between">
            <h2 class="text-[14px] font-semibold text-[#111827]">Salary Partition</h2>
            <RouterLink
              to="/splits"
              class="inline-flex items-center gap-0.5 text-[12px] font-medium text-[#33A7F5] hover:underline"
            >
              <span>Edit rule</span>
              <ChevronRight class="h-3.5 w-3.5" />
            </RouterLink>
          </div>

          <!-- Dual-Arc SVG Donut -->
          <div class="relative mx-auto my-6 flex h-[184px] w-[184px] items-center justify-center">
            <svg viewBox="0 0 160 160" class="h-full w-full -rotate-90">
              <circle
                cx="80"
                cy="80"
                r="66"
                fill="none"
                stroke="#F1F5F9"
                stroke-width="11"
              />
              <!-- Savings Vaults Arc -->
              <circle
                cx="80"
                cy="80"
                r="66"
                fill="none"
                stroke="#33A7F5"
                stroke-width="11"
                stroke-linecap="round"
                :stroke-dasharray="`${donutArcs.savingsLen} ${DONUT_CIRC}`"
                stroke-dashoffset="0"
              />
              <!-- Transfers & Bills Arc -->
              <circle
                cx="80"
                cy="80"
                r="66"
                fill="none"
                stroke="#9CA3AF"
                stroke-width="11"
                stroke-linecap="round"
                :stroke-dasharray="`${donutArcs.transfersLen} ${DONUT_CIRC}`"
                :stroke-dashoffset="donutArcs.transfersOffset"
              />
            </svg>

            <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
              <span class="text-[10px] font-medium leading-tight text-[#8A94A6]">
                Spend Account<br />Remainder
              </span>
              <span class="mt-1 text-[18px] font-bold tracking-tight text-[#111827] tabular-nums">
                {{ formatNgn(spendRemainderMinor) }}
              </span>
              <span class="mt-1 text-[10px] font-medium text-[#9CA3AF]">
                {{ leftForLivingPct }}% Left for Living
              </span>
            </div>
          </div>

          <!-- Bottom 2-Column Split Summary -->
          <div class="grid grid-cols-2 gap-3 border-t border-[#F3F4F6] pt-4">
            <RouterLink
              to="/destinations"
              class="group flex items-center justify-between border-l-2 border-[#33A7F5] pl-3"
            >
              <div>
                <p class="text-[14px] font-bold text-[#111827] tabular-nums">
                  {{ formatNgn(totalSavingsVaultsMinor) }}
                </p>
                <p class="text-[11px] text-[#8A94A6]">Savings Vaults</p>
              </div>
              <ChevronRight class="h-3.5 w-3.5 text-[#9CA3AF] transition-transform group-hover:translate-x-0.5" />
            </RouterLink>

            <RouterLink
              to="/destinations?tab=beneficiaries"
              class="group flex items-center justify-between border-l-2 border-[#6B7280] pl-3"
            >
              <div>
                <p class="text-[14px] font-bold text-[#111827] tabular-nums">
                  {{ formatNgn(totalTransfersBillsMinor) }}
                </p>
                <p class="text-[11px] text-[#8A94A6]">Transfers &amp; Bills</p>
              </div>
              <ChevronRight class="h-3.5 w-3.5 text-[#9CA3AF] transition-transform group-hover:translate-x-0.5" />
            </RouterLink>
          </div>
        </div>
      </section>

      <!-- Per-Destination Breakdown Table -->
      <section class="rounded-2xl border border-[#EBEBEB] bg-white p-6">
        <div class="flex items-center justify-between gap-4">
          <div>
            <h2 class="text-[14px] font-semibold text-[#111827]">Top Split Destinations</h2>
            <p class="mt-0.5 text-[12px] text-[#8A94A6]">
              Cumulative automated allocations by savings vault and beneficiary
            </p>
          </div>
          <RouterLink
            to="/destinations"
            class="text-[12px] font-medium text-[#33A7F5] hover:underline"
          >
            Manage destinations
          </RouterLink>
        </div>

        <div v-if="destinationBreakdown.length === 0" class="py-10 text-center text-[13px] text-[#9A9A9A]">
          No completed split allocations yet. Once your salary splits execute, your top destinations will appear here.
        </div>

        <div v-else class="mt-4 overflow-x-auto">
          <table class="w-full text-left text-[13px]">
            <thead>
              <tr class="border-b border-[#F0F0F0] text-[11px] font-medium uppercase tracking-wide text-[#9CA3AF]">
                <th class="pb-3 pr-4">Destination</th>
                <th class="pb-3 pr-4">Category</th>
                <th class="pb-3 pr-4">Allocations</th>
                <th class="pb-3 text-right">Total Allocated</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#F5F5F5]">
              <tr v-for="d in destinationBreakdown" :key="`${d.type}-${d.label}`" class="hover:bg-[#FAFAFA]">
                <td class="py-3.5 pr-4 font-semibold text-[#111827]">{{ d.label }}</td>
                <td class="py-3.5 pr-4">
                  <span
                    class="inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                    :class="
                      d.type === 'Savings Vault'
                        ? 'bg-[#EBF6FE] text-[#1465A3]'
                        : 'bg-[#F3F4F6] text-[#374151]'
                    "
                  >
                    {{ d.type }}
                  </span>
                </td>
                <td class="py-3.5 pr-4 text-[#6B7280] tabular-nums">{{ d.count }}</td>
                <td class="py-3.5 text-right font-bold text-[#111827] tabular-nums">
                  {{ formatNgn(d.totalMinor) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  </AppShell>
</template>
