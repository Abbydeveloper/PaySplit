<script setup lang="ts">
import { formatMinorUnits } from "@paysplit/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { CheckCircle2, Search, Send, ShieldCheck } from "lucide-vue-next";
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import AppShell from "@/components/AppShell.vue";
import { activityApi } from "@/lib/activity.api";
import { ApiError } from "@/lib/api";

const queryClient = useQueryClient();

const bannerError = ref<string | null>(null);
const bannerSuccess = ref<string | null>(null);
const payinAmountNaira = ref("600000");
const userSearch = ref("");
const activeTab = ref<"OVERVIEW" | "USERS" | "TRANSACTIONS">("OVERVIEW");

const overviewQuery = useQuery({
  queryKey: ["admin-overview"],
  queryFn: () => activityApi.adminOverview(),
});

const usersQuery = useQuery({
  queryKey: ["admin-users"],
  queryFn: () => activityApi.adminUsers(),
});

const txnsQuery = useQuery({
  queryKey: ["admin-transactions"],
  queryFn: () => activityApi.adminTransactions(),
});

const filteredUsers = computed(() => {
  const rows = usersQuery.data.value?.users ?? [];
  if (!userSearch.value.trim()) return rows;
  const q = userSearch.value.trim().toLowerCase();
  return rows.filter(
    (u) =>
      `${u.firstName} ${u.lastName}`.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q)
  );
});

const testPayinMutation = useMutation({
  mutationFn: (userId: string) =>
    activityApi.adminTestPayin({
      userId,
      amountMinor: Math.round(Number(payinAmountNaira.value) * 100),
      triggerAutoSplit: true,
    }),
  onSuccess: async (res) => {
    bannerError.value = null;
    bannerSuccess.value = `Test salary pay-in credited (${res.deposit.providerReference}) and auto-split triggered.`;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin-overview"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-users"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-transactions"] }),
    ]);
  },
  onError: (err) => {
    bannerError.value = err instanceof ApiError ? err.message : "Test pay-in failed.";
  },
});

const approveKycMutation = useMutation({
  mutationFn: (userId: string) => activityApi.adminKycOverride(userId, "APPROVED"),
  onSuccess: async () => {
    bannerError.value = null;
    bannerSuccess.value = "User KYC approved (audit logged).";
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin-overview"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-users"] }),
    ]);
  },
  onError: (err) => {
    bannerError.value = err instanceof ApiError ? err.message : "KYC override failed.";
  },
});
</script>

<template>
  <AppShell full-bleed>
    <!-- Figma Admin Dark Hero -->
    <section class="ps-hero-bg text-white">
      <div
        class="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-4 py-7 sm:px-6 lg:px-8"
      >
        <div>
          <div class="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#33A7F5]">
            <ShieldCheck class="h-3.5 w-3.5" />
            <span>Admin Operations Console</span>
          </div>
          <h1 class="mt-1 text-2xl font-medium tracking-tight text-white">
            Paysplit Admin Dashboard
          </h1>
        </div>

        <div class="flex items-center gap-2.5 rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2">
          <label class="text-xs text-slate-300">Test Salary Pay-In (₦):</label>
          <input
            v-model="payinAmountNaira"
            type="number"
            min="100"
            class="w-28 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-semibold text-white tabular-nums focus:border-[#33A7F5] focus:outline-none"
          />
        </div>
      </div>
    </section>

    <div class="mx-auto max-w-[1280px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <!-- Breadcrumb & Tabs -->
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#EBEBEB] pb-3">
        <div class="flex items-center gap-6">
          <button
            v-for="tab in [
              { id: 'OVERVIEW', label: 'Overview' },
              { id: 'USERS', label: 'Manage Users' },
              { id: 'TRANSACTIONS', label: 'Ledger Transactions' },
            ] as const"
            :key="tab.id"
            type="button"
            :class="[
              'relative pb-3 -mb-3 text-xs font-medium transition-colors cursor-pointer',
              activeTab === tab.id
                ? 'font-semibold text-[#111827]'
                : 'text-[#7C7C7C] hover:text-[#111827]',
            ]"
            @click="activeTab = tab.id"
          >
            {{ tab.label }}
            <span
              v-if="activeTab === tab.id"
              class="absolute inset-x-0 bottom-0 h-[2.5px] rounded-t-full bg-[#33A7F5]"
            />
          </button>
        </div>
        <RouterLink to="/dashboard" class="text-xs font-medium text-[#33A7F5] hover:underline">
          Back to User Dashboard
        </RouterLink>
      </div>

      <div
        v-if="bannerError"
        role="alert"
        class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
      >
        {{ bannerError }}
      </div>
      <div
        v-if="bannerSuccess"
        class="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700"
      >
        {{ bannerSuccess }}
      </div>

      <!-- 4 Figma Soft-Blue KPIs -->
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div class="rounded-2xl bg-[#F4F8FB] p-5">
          <p class="text-xs font-medium text-[#5F5F5F]">Total Customers</p>
          <p class="mt-2 text-2xl font-bold text-[#111827] tabular-nums">
            {{ overviewQuery.data.value?.overview.totalUsers ?? 0 }}
          </p>
          <p class="mt-2 text-[11px] font-medium text-[#34C759]">
            {{ overviewQuery.data.value?.overview.kycApprovedUsers ?? 0 }} KYC approved
          </p>
        </div>
        <div class="rounded-2xl bg-[#F4F8FB] p-5">
          <p class="text-xs font-medium text-[#5F5F5F]">Active Salary Accounts</p>
          <p class="mt-2 text-2xl font-bold text-[#111827] tabular-nums">
            {{ overviewQuery.data.value?.overview.activeSalaryAccounts ?? 0 }}
          </p>
          <p class="mt-2 text-[11px] text-[#7C7C7C]">Provisioned virtual NUBANs</p>
        </div>
        <div class="rounded-2xl bg-[#F4F8FB] p-5">
          <p class="text-xs font-medium text-[#5F5F5F]">Confirmed Salary Volume</p>
          <p class="mt-2 text-2xl font-bold text-[#111827] tabular-nums">
            {{ formatMinorUnits(overviewQuery.data.value?.overview.totalSalaryVolumeMinor ?? 0) }}
          </p>
          <p class="mt-2 text-[11px] text-[#7C7C7C]">Ledger-verified deposits</p>
        </div>
        <div class="rounded-2xl bg-[#F4F8FB] p-5">
          <p class="text-xs font-medium text-[#5F5F5F]">Split Executions</p>
          <p class="mt-2 text-2xl font-bold text-[#111827] tabular-nums">
            {{ overviewQuery.data.value?.overview.totalSplitExecutions ?? 0 }}
          </p>
          <p class="mt-2 text-[11px] font-medium text-rose-500">
            {{ overviewQuery.data.value?.overview.failedItems ?? 0 }} failed items
          </p>
        </div>
      </div>

      <!-- Manage Users -->
      <section
        v-if="activeTab === 'OVERVIEW' || activeTab === 'USERS'"
        class="rounded-2xl border border-[#EBEBEB] bg-white p-5"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-sm font-semibold text-[#111827]">
            Manage Users &amp; Test Salary Pay-Ins
          </h2>
          <div class="relative">
            <Search class="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#9A9A9A]" />
            <input
              v-model="userSearch"
              type="text"
              placeholder="Search user name or email"
              class="w-56 rounded-lg border border-[#E6E6E6] bg-[#FBFBFB] py-1.5 pl-8 pr-3 text-xs text-[#111827] placeholder-[#9A9A9A] focus:border-[#33A7F5] focus:outline-none"
            />
          </div>
        </div>

        <div class="mt-4 overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="border-b border-[#F0F0F0] text-[11px] font-medium text-[#9A9A9A]">
                <th class="pb-3 pr-4">User</th>
                <th class="pb-3 pr-4">KYC Status</th>
                <th class="pb-3 pr-4">Salary Account</th>
                <th class="pb-3 pr-4 text-right">Balance</th>
                <th class="pb-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#F5F5F5]">
              <tr v-for="u in filteredUsers" :key="u.id" class="hover:bg-[#FBFBFB]">
                <td class="py-3.5 pr-4">
                  <p class="font-semibold text-[#111827]">{{ u.firstName }} {{ u.lastName }}</p>
                  <p class="text-[11px] text-[#7C7C7C]">{{ u.email }} · {{ u.role }}</p>
                </td>
                <td class="py-3.5 pr-4">
                  <span
                    :class="[
                      'rounded-full px-2.5 py-0.5 text-[10px] font-semibold',
                      u.kycStatus === 'APPROVED'
                        ? 'bg-emerald-50 text-[#34C759]'
                        : u.kycStatus === 'REJECTED'
                          ? 'bg-rose-50 text-rose-600'
                          : 'bg-amber-50 text-amber-600',
                    ]"
                  >
                    {{ u.kycStatus }}
                  </span>
                </td>
                <td class="py-3.5 pr-4 text-[#5F5F5F]">
                  <span v-if="u.salaryAccount" class="font-mono text-[11px]">
                    {{ u.salaryAccount.bankName }} · {{ u.salaryAccount.accountNumber }}
                  </span>
                  <span v-else class="text-[#9A9A9A]">Not provisioned</span>
                </td>
                <td class="py-3.5 pr-4 text-right font-bold text-[#111827] tabular-nums">
                  {{ formatMinorUnits(u.salaryAccount?.balanceMinor ?? 0) }}
                </td>
                <td class="whitespace-nowrap py-3.5 text-right">
                  <button
                    v-if="u.kycStatus !== 'APPROVED'"
                    type="button"
                    class="mr-2 inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-[#34C759] hover:bg-emerald-100 cursor-pointer"
                    @click="approveKycMutation.mutate(u.id)"
                  >
                    <CheckCircle2 class="h-3.5 w-3.5" />
                    <span>Approve KYC</span>
                  </button>
                  <button
                    v-if="u.salaryAccount"
                    type="button"
                    :disabled="testPayinMutation.isPending.value"
                    class="inline-flex items-center gap-1 rounded-xl bg-[#33A7F5] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#2986C4] cursor-pointer"
                    @click="testPayinMutation.mutate(u.id)"
                  >
                    <Send class="h-3.5 w-3.5" />
                    <span>Send Test Salary</span>
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Platform Ledger Transactions -->
      <section
        v-if="activeTab === 'OVERVIEW' || activeTab === 'TRANSACTIONS'"
        class="rounded-2xl border border-[#EBEBEB] bg-white p-5"
      >
        <h2 class="text-sm font-semibold text-[#111827]">Recent Platform Ledger Transactions</h2>
        <div class="mt-4 overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="border-b border-[#F0F0F0] text-[11px] font-medium text-[#9A9A9A]">
                <th class="pb-3 pr-4">Date</th>
                <th class="pb-3 pr-4">User</th>
                <th class="pb-3 pr-4">Reference</th>
                <th class="pb-3 pr-4">Type</th>
                <th class="pb-3 pr-4">Status</th>
                <th class="pb-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#F5F5F5]">
              <tr v-for="t in txnsQuery.data.value?.transactions ?? []" :key="t.id">
                <td class="py-3 pr-4 text-[#7C7C7C]">{{ new Date(t.createdAt).toLocaleString() }}</td>
                <td class="py-3 pr-4 text-[#414141]">{{ t.userEmail }}</td>
                <td class="py-3 pr-4 font-mono text-[11px] text-[#111827]">{{ t.reference }}</td>
                <td class="py-3 pr-4 text-[#5F5F5F]">{{ t.type }}</td>
                <td class="py-3 pr-4">
                  <span class="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-[#34C759]">
                    {{ t.status }}
                  </span>
                </td>
                <td class="py-3 text-right font-bold text-[#111827] tabular-nums">
                  {{ formatMinorUnits(t.amountMinor) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  </AppShell>
</template>
