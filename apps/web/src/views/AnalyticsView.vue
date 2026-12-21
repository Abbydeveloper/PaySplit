<script setup lang="ts">
import { formatMinorUnits } from "@paysplit/shared";
import { useQuery } from "@tanstack/vue-query";
import { Download, PieChart, TrendingUp, Wallet } from "lucide-vue-next";
import { computed } from "vue";
import { RouterLink } from "vue-router";
import AppShell from "@/components/AppShell.vue";
import { accountsApi } from "@/lib/accounts.api";
import { activityApi } from "@/lib/activity.api";
import { splitsApi } from "@/lib/splits.api";

const txQuery = useQuery({
  queryKey: ["transactions", "analytics"],
  queryFn: () => activityApi.listTransactions({ limit: 100 }),
});

const walletsQuery = useQuery({
  queryKey: ["wallets"],
  queryFn: () => accountsApi.listWallets(),
});

const rulesQuery = useQuery({
  queryKey: ["split-rules"],
  queryFn: () => splitsApi.listRules(),
});

const transactions = computed(() => txQuery.data.value?.transactions ?? []);
const wallets = computed(() => walletsQuery.data.value?.wallets ?? []);
const rules = computed(() => rulesQuery.data.value?.rules ?? []);

const totalReceivedMinor = computed(() =>
  transactions.value
    .filter((t) => t.type === "SALARY_IN" && t.status === "SUCCESS")
    .reduce((sum, t) => sum + Number(t.amountMinor), 0)
);

const totalWalletsOutMinor = computed(() =>
  transactions.value
    .filter((t) => t.type === "WALLET_ALLOCATION" && t.status === "SUCCESS")
    .reduce((sum, t) => sum + Number(t.amountMinor), 0)
);

const totalBeneficiaryOutMinor = computed(() =>
  transactions.value
    .filter((t) => t.type === "BENEFICIARY_TRANSFER" && t.status === "SUCCESS")
    .reduce((sum, t) => sum + Number(t.amountMinor), 0)
);

const totalSplitMinor = computed(
  () => totalWalletsOutMinor.value + totalBeneficiaryOutMinor.value
);

const savingsRatePct = computed(() => {
  if (totalReceivedMinor.value <= 0) return 0;
  return Math.min(100, Math.round((totalWalletsOutMinor.value / totalReceivedMinor.value) * 100));
});

const destinationBreakdown = computed(() => {
  const map = new Map<string, { label: string; type: string; totalMinor: number; count: number }>();
  for (const t of transactions.value) {
    if (t.status !== "SUCCESS") continue;
    if (t.type !== "WALLET_ALLOCATION" && t.type !== "BENEFICIARY_TRANSFER") continue;
    const key = `${t.type}:${t.destinationLabel}`;
    const existing = map.get(key) ?? {
      label: t.destinationLabel,
      type: t.type === "WALLET_ALLOCATION" ? "Wallet" : "Beneficiary",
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
      <!-- Header -->
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-xl font-semibold text-[#111827]">Analytics</h1>
          <p class="mt-0.5 text-xs text-[#7C7C7C]">
            <RouterLink to="/dashboard" class="text-[#33A7F5] hover:underline">Dashboard</RouterLink>
            <span class="mx-1.5">/</span>
            <span>Analytics</span>
          </p>
        </div>

        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-xl bg-[#33A7F5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2986C4] cursor-pointer"
          @click="activityApi.downloadStatementPdf()"
        >
          <Download class="h-3.5 w-3.5" />
          <span>Export Report</span>
        </button>
      </div>

      <!-- 3 KPI Cards -->
      <section class="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div class="rounded-2xl bg-[#F4F8FB] p-5">
          <div class="flex items-center justify-between">
            <p class="text-xs font-medium text-[#5F5F5F]">Total Salary Received</p>
            <TrendingUp class="h-4 w-4 text-[#33A7F5]" />
          </div>
          <p class="mt-2 text-2xl font-bold text-[#111827] tabular-nums">
            {{ formatNgn(totalReceivedMinor) }}
          </p>
          <p class="mt-2 text-[11px] text-[#7C7C7C]">Across all completed salary pay-ins</p>
        </div>

        <div class="rounded-2xl bg-[#F4F8FB] p-5">
          <div class="flex items-center justify-between">
            <p class="text-xs font-medium text-[#5F5F5F]">Total Automated Splits</p>
            <PieChart class="h-4 w-4 text-[#33A7F5]" />
          </div>
          <p class="mt-2 text-2xl font-bold text-[#111827] tabular-nums">
            {{ formatNgn(totalSplitMinor) }}
          </p>
          <p class="mt-2 text-[11px] text-[#7C7C7C]">
            {{ rules.filter((r) => r.status === "ACTIVE").length }} active split rules
          </p>
        </div>

        <div class="rounded-2xl bg-[#F4F8FB] p-5">
          <div class="flex items-center justify-between">
            <p class="text-xs font-medium text-[#5F5F5F]">Savings Allocation Rate</p>
            <Wallet class="h-4 w-4 text-[#34C759]" />
          </div>
          <p class="mt-2 text-2xl font-bold text-[#111827] tabular-nums">{{ savingsRatePct }}%</p>
          <p class="mt-2 text-[11px] text-[#7C7C7C]">
            {{ wallets.length }} savings wallet{{ wallets.length === 1 ? "" : "s" }} funded
          </p>
        </div>
      </section>

      <!-- Distribution Breakdown -->
      <section class="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div class="rounded-2xl border border-[#EBEBEB] bg-white p-5 lg:col-span-5">
          <h2 class="text-sm font-semibold text-[#111827]">Distribution Mix</h2>
          <p class="mt-0.5 text-xs text-[#7C7C7C]">Wallets vs. external beneficiary payouts</p>

          <div class="mt-6 space-y-4">
            <div>
              <div class="flex items-center justify-between text-xs">
                <span class="font-medium text-[#414141]">Internal Wallets</span>
                <span class="font-bold text-[#111827] tabular-nums">
                  {{ formatNgn(totalWalletsOutMinor) }}
                </span>
              </div>
              <div class="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#F0F0F0]">
                <div
                  class="h-full rounded-full bg-[#33A7F5]"
                  :style="{
                    width: `${totalSplitMinor > 0 ? Math.round((totalWalletsOutMinor / totalSplitMinor) * 100) : 0}%`,
                  }"
                />
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between text-xs">
                <span class="font-medium text-[#414141]">External Beneficiaries</span>
                <span class="font-bold text-[#111827] tabular-nums">
                  {{ formatNgn(totalBeneficiaryOutMinor) }}
                </span>
              </div>
              <div class="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#F0F0F0]">
                <div
                  class="h-full rounded-full bg-[#111827]"
                  :style="{
                    width: `${totalSplitMinor > 0 ? Math.round((totalBeneficiaryOutMinor / totalSplitMinor) * 100) : 0}%`,
                  }"
                />
              </div>
            </div>
          </div>
        </div>

        <div class="rounded-2xl border border-[#EBEBEB] bg-white p-5 lg:col-span-7">
          <h2 class="text-sm font-semibold text-[#111827]">Top Split Destinations</h2>
          <div v-if="destinationBreakdown.length === 0" class="py-10 text-center text-xs text-[#9A9A9A]">
            Run a split to see per-destination analytics here.
          </div>
          <div v-else class="mt-4 overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead>
                <tr class="border-b border-[#F0F0F0] text-[11px] font-medium text-[#9A9A9A]">
                  <th class="pb-2.5 pr-4">Destination</th>
                  <th class="pb-2.5 pr-4">Type</th>
                  <th class="pb-2.5 pr-4">Transfers</th>
                  <th class="pb-2.5 text-right">Total Allocated</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#F5F5F5]">
                <tr v-for="d in destinationBreakdown" :key="d.label">
                  <td class="py-3 pr-4 font-semibold text-[#111827]">{{ d.label }}</td>
                  <td class="py-3 pr-4 text-[#7C7C7C]">{{ d.type }}</td>
                  <td class="py-3 pr-4 text-[#7C7C7C]">{{ d.count }}</td>
                  <td class="py-3 text-right font-bold text-[#111827] tabular-nums">
                    {{ formatNgn(d.totalMinor) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  </AppShell>
</template>
