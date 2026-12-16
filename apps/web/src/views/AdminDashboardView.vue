<script setup lang="ts">
import { formatMinorUnits } from "@paysplit/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { CheckCircle2, Send, ShieldCheck } from "lucide-vue-next";
import { ref } from "vue";
import AppShell from "@/components/AppShell.vue";
import { activityApi } from "@/lib/activity.api";
import { ApiError } from "@/lib/api";

const queryClient = useQueryClient();

const bannerError = ref<string | null>(null);
const bannerSuccess = ref<string | null>(null);
const payinAmountNaira = ref("600000");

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
  <AppShell>
    <div class="space-y-6">
      <section class="rounded-2xl bg-[#071B34] p-6 text-white shadow-sm">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div class="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sky-300">
              <ShieldCheck class="h-4 w-4" />
              <span>Admin Operations Console</span>
            </div>
            <h1 class="mt-1 text-2xl font-bold">PaySplit Admin Dashboard</h1>
          </div>
          <div class="flex items-center gap-2">
            <label class="text-xs text-slate-300">Test Pay-in (NGN):</label>
            <input
              v-model="payinAmountNaira"
              type="number"
              min="100"
              class="w-32 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-sm text-white"
            />
          </div>
        </div>
      </section>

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

      <!-- KPIs -->
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div class="rounded-2xl border border-slate-200 bg-white p-4">
          <p class="text-xs text-slate-500">Total Customers</p>
          <p class="mt-1 text-2xl font-bold text-slate-900">
            {{ overviewQuery.data.value?.overview.totalUsers ?? 0 }}
          </p>
          <p class="mt-0.5 text-xs text-emerald-600">
            {{ overviewQuery.data.value?.overview.kycApprovedUsers ?? 0 }} KYC approved
          </p>
        </div>
        <div class="rounded-2xl border border-slate-200 bg-white p-4">
          <p class="text-xs text-slate-500">Active Salary Accounts</p>
          <p class="mt-1 text-2xl font-bold text-slate-900">
            {{ overviewQuery.data.value?.overview.activeSalaryAccounts ?? 0 }}
          </p>
        </div>
        <div class="rounded-2xl border border-slate-200 bg-white p-4">
          <p class="text-xs text-slate-500">Confirmed Salary Volume</p>
          <p class="mt-1 text-2xl font-bold text-slate-900">
            {{ formatMinorUnits(overviewQuery.data.value?.overview.totalSalaryVolumeMinor ?? 0) }}
          </p>
        </div>
        <div class="rounded-2xl border border-slate-200 bg-white p-4">
          <p class="text-xs text-slate-500">Split Executions</p>
          <p class="mt-1 text-2xl font-bold text-slate-900">
            {{ overviewQuery.data.value?.overview.totalSplitExecutions ?? 0 }}
          </p>
          <p class="mt-0.5 text-xs text-rose-600">
            {{ overviewQuery.data.value?.overview.failedItems ?? 0 }} failed items
          </p>
        </div>
      </div>

      <!-- Manage Users -->
      <section class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div class="border-b border-slate-200 px-5 py-4">
          <h2 class="text-base font-semibold text-slate-900">Manage Users &amp; Test Salary Pay-ins</h2>
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-slate-200 text-sm">
            <thead class="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th class="px-4 py-3">User</th>
                <th class="px-4 py-3">KYC</th>
                <th class="px-4 py-3">Salary Account</th>
                <th class="px-4 py-3 text-right">Balance</th>
                <th class="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="u in usersQuery.data.value?.users ?? []" :key="u.id">
                <td class="px-4 py-3">
                  <p class="font-medium text-slate-900">{{ u.firstName }} {{ u.lastName }}</p>
                  <p class="text-xs text-slate-500">{{ u.email }} · {{ u.role }}</p>
                </td>
                <td class="px-4 py-3 text-xs font-medium">{{ u.kycStatus }}</td>
                <td class="px-4 py-3 text-xs text-slate-600">
                  <span v-if="u.salaryAccount">
                    {{ u.salaryAccount.bankName }} · {{ u.salaryAccount.accountNumber }}
                  </span>
                  <span v-else class="text-slate-400">Not provisioned</span>
                </td>
                <td class="px-4 py-3 text-right font-mono text-xs font-semibold">
                  {{ formatMinorUnits(u.salaryAccount?.balanceMinor ?? 0) }}
                </td>
                <td class="whitespace-nowrap px-4 py-3 text-right">
                  <button
                    v-if="u.kycStatus !== 'APPROVED'"
                    type="button"
                    class="mr-2 inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                    @click="approveKycMutation.mutate(u.id)"
                  >
                    <CheckCircle2 class="h-3.5 w-3.5" />
                    <span>Approve KYC</span>
                  </button>
                  <button
                    v-if="u.salaryAccount"
                    type="button"
                    :disabled="testPayinMutation.isPending.value"
                    class="inline-flex items-center gap-1 rounded-lg bg-sky-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-600 cursor-pointer"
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

      <!-- Platform Transactions -->
      <section class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div class="border-b border-slate-200 px-5 py-4">
          <h2 class="text-base font-semibold text-slate-900">Recent Platform Ledger Transactions</h2>
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-slate-200 text-xs">
            <thead class="bg-slate-50 text-left font-semibold uppercase text-slate-500">
              <tr>
                <th class="px-4 py-3">Date</th>
                <th class="px-4 py-3">User</th>
                <th class="px-4 py-3">Reference</th>
                <th class="px-4 py-3">Type</th>
                <th class="px-4 py-3">Status</th>
                <th class="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="t in txnsQuery.data.value?.transactions ?? []" :key="t.id">
                <td class="px-4 py-2.5 text-slate-500">{{ new Date(t.createdAt).toLocaleString() }}</td>
                <td class="px-4 py-2.5 text-slate-700">{{ t.userEmail }}</td>
                <td class="px-4 py-2.5 font-mono text-slate-800">{{ t.reference }}</td>
                <td class="px-4 py-2.5 text-slate-600">{{ t.type }}</td>
                <td class="px-4 py-2.5 font-medium">{{ t.status }}</td>
                <td class="px-4 py-2.5 text-right font-mono font-semibold text-slate-900">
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
