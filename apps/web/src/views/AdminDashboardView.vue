<script setup lang="ts">
import { formatMinorUnits } from "@paysplit/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import {
  CheckCircle2,
  ChevronRight,
  Eye,
  Search,
  Send,
  Wallet,
} from "lucide-vue-next";
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import AppShell from "@/components/AppShell.vue";
import { activityApi } from "@/lib/activity.api";
import { ApiError } from "@/lib/api";
import { useAuthStore } from "@/stores/auth.store";

const auth = useAuthStore();
const queryClient = useQueryClient();

const bannerError = ref<string | null>(null);
const bannerSuccess = ref<string | null>(null);
const payinAmountNaira = ref("600000");
const userSearch = ref("");
const txSearch = ref("");
const kycFilter = ref<"ALL" | "APPROVED" | "PENDING">("ALL");
const activeTab = ref<"OVERVIEW" | "USERS" | "LEDGER">("OVERVIEW");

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

const allUsers = computed(() => usersQuery.data.value?.users ?? []);
const allTxns = computed(() => txnsQuery.data.value?.transactions ?? []);

const greetingText = computed(() => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
});

const formattedToday = computed(() =>
  new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  })
);

const totalUsersCount = computed(
  () => overviewQuery.data.value?.overview.totalUsers ?? allUsers.value.length
);

const verifiedUsersCount = computed(
  () => overviewQuery.data.value?.overview.kycApprovedUsers ?? 0
);

const pendingUsersCount = computed(() =>
  Math.max(0, totalUsersCount.value - verifiedUsersCount.value)
);

const verificationRatePct = computed(() => {
  if (totalUsersCount.value <= 0) return 0;
  return Math.round((verifiedUsersCount.value / totalUsersCount.value) * 100);
});

const totalSalaryPaidMinor = computed(
  () => overviewQuery.data.value?.overview.totalSalaryVolumeMinor ?? 0
);

const activeSalaryAccountsCount = computed(
  () => overviewQuery.data.value?.overview.activeSalaryAccounts ?? 0
);

const filteredUsers = computed(() => {
  let rows = allUsers.value;
  if (kycFilter.value === "APPROVED") {
    rows = rows.filter((u) => u.kycStatus === "APPROVED");
  } else if (kycFilter.value === "PENDING") {
    rows = rows.filter((u) => u.kycStatus !== "APPROVED");
  }
  if (userSearch.value.trim()) {
    const q = userSearch.value.trim().toLowerCase();
    rows = rows.filter(
      (u) =>
        `${u.firstName} ${u.lastName}`.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
    );
  }
  return rows;
});

const filteredTxns = computed(() => {
  const rows = allTxns.value;
  if (!txSearch.value.trim()) return rows;
  const q = txSearch.value.trim().toLowerCase();
  return rows.filter(
    (t) =>
      t.userEmail.toLowerCase().includes(q) ||
      t.reference.toLowerCase().includes(q) ||
      t.type.toLowerCase().includes(q)
  );
});

const recentUsers = computed(() => filteredUsers.value.slice(0, 7));
const recentSalaryTxns = computed(() => filteredTxns.value.slice(0, 7));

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

function formatShortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatKycLabel(status: string) {
  if (status === "APPROVED") return "Verified";
  if (status === "REJECTED") return "Rejected";
  return "Pending";
}
</script>

<template>
  <AppShell>
    <div class="space-y-6">
      <!-- Top Admin Greeting + Tabs + Test Pay-In Toolbar (Exact Figma Light Layout) -->
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 class="text-[24px] font-semibold tracking-tight text-[#111827]">
            {{ greetingText }}, {{ auth.user?.firstName || "Admin" }}!
          </h1>
          <p class="mt-1 text-[13px] text-[#8A94A6]">{{ formattedToday }}</p>
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <!-- Figma Admin Nav Tabs -->
          <div class="inline-flex items-center rounded-xl border border-[#EBEBEB] bg-white p-1">
            <button
              v-for="tab in [
                { id: 'OVERVIEW', label: 'Overview' },
                { id: 'USERS', label: 'Manage Users' },
                { id: 'LEDGER', label: 'Full Ledger' },
              ] as const"
              :key="tab.id"
              type="button"
              :class="[
                'cursor-pointer rounded-lg px-3.5 py-1.5 text-[12px] font-medium transition-colors',
                activeTab === tab.id
                  ? 'bg-[#111827] text-white'
                  : 'text-[#6B7280] hover:text-[#111827]',
              ]"
              @click="activeTab = tab.id"
            >
              {{ tab.label }}
            </button>
          </div>

          <div class="flex items-center gap-2 rounded-xl border border-[#EBEBEB] bg-white px-3 py-1.5">
            <label class="text-[11px] font-medium text-[#6B7280]">Test Pay-In (₦):</label>
            <input
              v-model="payinAmountNaira"
              type="number"
              min="100"
              class="w-24 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-1 text-[12px] font-semibold text-[#111827] tabular-nums focus:border-[#33A7F5] focus:outline-none"
            />
          </div>

          <RouterLink
            to="/dashboard"
            class="text-[12px] font-medium text-[#33A7F5] hover:underline"
          >
            User View
          </RouterLink>
        </div>
      </div>

      <!-- Status Banners -->
      <div
        v-if="bannerError"
        role="alert"
        class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[12px] font-medium text-rose-700"
      >
        {{ bannerError }}
      </div>
      <div
        v-if="bannerSuccess"
        class="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[12px] font-medium text-emerald-700"
      >
        {{ bannerSuccess }}
      </div>

      <!-- 4 Soft Ice-Blue Figma KPI Cards -->
      <section class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          class="group cursor-pointer rounded-2xl border border-[#E7F2FC] bg-gradient-to-b from-[#F4F9FE] to-[#FAFCFF] p-5 text-left transition-all hover:border-[#33A7F5]/50"
          @click="
            kycFilter = 'ALL';
            activeTab = 'USERS';
          "
        >
          <div class="flex items-center justify-between">
            <p class="text-[13px] font-medium text-[#6B7280]">Total Users</p>
            <ChevronRight class="h-4 w-4 text-[#9CA3AF] transition-transform group-hover:translate-x-0.5" />
          </div>
          <p class="mt-3 text-[26px] font-bold tracking-tight text-[#111827] tabular-nums">
            {{ totalUsersCount }}
          </p>
          <div class="mt-3 flex items-center justify-between gap-2 text-[11px]">
            <span class="text-[#8A94A6]">Enrolled Employees</span>
            <span class="font-semibold text-[#33A7F5]">Browse/view all</span>
          </div>
        </button>

        <button
          type="button"
          class="group cursor-pointer rounded-2xl border border-[#E7F2FC] bg-gradient-to-b from-[#F4F9FE] to-[#FAFCFF] p-5 text-left transition-all hover:border-[#33A7F5]/50"
          @click="
            kycFilter = 'APPROVED';
            activeTab = 'USERS';
          "
        >
          <div class="flex items-center justify-between">
            <p class="text-[13px] font-medium text-[#6B7280]">Verified Users</p>
            <ChevronRight class="h-4 w-4 text-[#9CA3AF] transition-transform group-hover:translate-x-0.5" />
          </div>
          <p class="mt-3 text-[26px] font-bold tracking-tight text-[#111827] tabular-nums">
            {{ verifiedUsersCount }}
          </p>
          <p class="mt-3 text-[11px] text-[#8A94A6]">
            {{ verificationRatePct }}% verification rate
          </p>
        </button>

        <button
          type="button"
          class="group cursor-pointer rounded-2xl border border-[#E7F2FC] bg-gradient-to-b from-[#F4F9FE] to-[#FAFCFF] p-5 text-left transition-all hover:border-[#33A7F5]/50"
          @click="
            kycFilter = 'PENDING';
            activeTab = 'USERS';
          "
        >
          <div class="flex items-center justify-between">
            <p class="text-[13px] font-medium text-[#6B7280]">Pending Verification</p>
            <ChevronRight class="h-4 w-4 text-[#9CA3AF] transition-transform group-hover:translate-x-0.5" />
          </div>
          <p class="mt-3 text-[26px] font-bold tracking-tight text-[#111827] tabular-nums">
            {{ pendingUsersCount }}
          </p>
          <p class="mt-3 text-[11px] text-[#8A94A6]">Pending compliance ID review</p>
        </button>

        <button
          type="button"
          class="group cursor-pointer rounded-2xl border border-[#E7F2FC] bg-gradient-to-b from-[#F4F9FE] to-[#FAFCFF] p-5 text-left transition-all hover:border-[#33A7F5]/50"
          @click="activeTab = 'LEDGER'"
        >
          <div class="flex items-center justify-between">
            <p class="text-[13px] font-medium text-[#6B7280]">Total Salary Paid</p>
            <ChevronRight class="h-4 w-4 text-[#9CA3AF] transition-transform group-hover:translate-x-0.5" />
          </div>
          <p class="mt-3 text-[26px] font-bold tracking-tight text-[#111827] tabular-nums">
            {{ formatMinorUnits(totalSalaryPaidMinor) }}
          </p>
          <p class="mt-3 text-[11px] text-[#8A94A6]">
            Disbursed across {{ activeSalaryAccountsCount }} active account{{
              activeSalaryAccountsCount === 1 ? "" : "s"
            }}
          </p>
        </button>
      </section>

      <!-- ================================================================
           OVERVIEW TAB — FIGMA SIDE-BY-SIDE "Recent Users" & "Recent Salary payment"
           ================================================================ -->
      <section v-if="activeTab === 'OVERVIEW'" class="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <!-- Left Card: Recent Users -->
        <div class="flex flex-col justify-between rounded-2xl border border-[#EBEBEB] bg-white p-5">
          <div>
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h2 class="text-[15px] font-semibold text-[#111827]">Recent Users</h2>
              <div class="relative">
                <Search class="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#9CA3AF]" />
                <input
                  v-model="userSearch"
                  type="text"
                  placeholder="Search"
                  class="w-44 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] py-1.5 pl-8 pr-3 text-[12px] text-[#111827] placeholder-[#9CA3AF] focus:border-[#33A7F5] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div class="mt-4 overflow-x-auto">
              <table class="w-full text-left text-[12px]">
                <thead>
                  <tr class="border-b border-[#F3F4F6] text-[11px] font-medium text-[#9CA3AF]">
                    <th class="pb-3 pr-3">Employee</th>
                    <th class="pb-3 pr-3">Verification</th>
                    <th class="pb-3 pr-3">Status</th>
                    <th class="pb-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#F5F5F5]">
                  <tr v-for="u in recentUsers" :key="u.id" class="hover:bg-[#FAFAFA]">
                    <td class="py-3 pr-3">
                      <p class="font-semibold text-[#111827]">{{ u.firstName }} {{ u.lastName }}</p>
                      <p class="text-[11px] text-[#8A94A6]">{{ u.email }}</p>
                    </td>
                    <td class="py-3 pr-3 text-[#4B5563]">
                      {{ formatKycLabel(u.kycStatus) }}
                    </td>
                    <td class="py-3 pr-3">
                      <span
                        :class="[
                          'inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold',
                          u.kycStatus === 'APPROVED'
                            ? 'bg-[#ECFDF3] text-[#16A34A]'
                            : u.kycStatus === 'REJECTED'
                              ? 'bg-rose-50 text-rose-600'
                              : 'bg-amber-50 text-amber-600',
                        ]"
                      >
                        {{ u.kycStatus === "APPROVED" ? "Active" : formatKycLabel(u.kycStatus) }}
                      </span>
                    </td>
                    <td class="py-3 text-right">
                      <button
                        type="button"
                        title="Manage user"
                        class="inline-flex cursor-pointer items-center justify-center rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                        @click="
                          userSearch = u.email;
                          activeTab = 'USERS';
                        "
                      >
                        <Eye class="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div class="mt-4 flex items-center justify-between border-t border-[#F3F4F6] pt-3.5 text-[12px]">
            <span class="text-[#8A94A6]">
              Showing {{ recentUsers.length }} of {{ filteredUsers.length }} users
            </span>
            <button
              type="button"
              class="inline-flex cursor-pointer items-center gap-0.5 font-medium text-[#33A7F5] hover:underline"
              @click="activeTab = 'USERS'"
            >
              <span>View Full List</span>
              <ChevronRight class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <!-- Right Card: Recent Salary payment -->
        <div class="flex flex-col justify-between rounded-2xl border border-[#EBEBEB] bg-white p-5">
          <div>
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h2 class="text-[15px] font-semibold text-[#111827]">Recent Salary payment</h2>
              <div class="relative">
                <Search class="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#9CA3AF]" />
                <input
                  v-model="txSearch"
                  type="text"
                  placeholder="Search"
                  class="w-44 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] py-1.5 pl-8 pr-3 text-[12px] text-[#111827] placeholder-[#9CA3AF] focus:border-[#33A7F5] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div class="mt-4 overflow-x-auto">
              <table class="w-full text-left text-[12px]">
                <thead>
                  <tr class="border-b border-[#F3F4F6] text-[11px] font-medium text-[#9CA3AF]">
                    <th class="pb-3 pr-3">Employee</th>
                    <th class="pb-3 pr-3">Pay ID</th>
                    <th class="pb-3 pr-3">Status</th>
                    <th class="pb-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#F5F5F5]">
                  <tr v-for="t in recentSalaryTxns" :key="t.id" class="hover:bg-[#FAFAFA]">
                    <td class="py-3 pr-3">
                      <div class="flex items-center gap-2.5">
                        <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EBF6FE] text-[#33A7F5]">
                          <Wallet class="h-3.5 w-3.5" />
                        </span>
                        <div class="min-w-0">
                          <p class="truncate font-semibold text-[#111827]">{{ t.userEmail }}</p>
                          <p class="text-[10px] text-[#8A94A6]">{{ formatShortDate(t.createdAt) }}</p>
                        </div>
                      </div>
                    </td>
                    <td class="py-3 pr-3 font-mono text-[11px] text-[#6B7280]">
                      {{ t.reference.slice(0, 14) }}
                    </td>
                    <td class="py-3 pr-3">
                      <span
                        :class="[
                          'inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold',
                          t.status === 'SUCCESS'
                            ? 'bg-[#ECFDF3] text-[#16A34A]'
                            : t.status === 'FAILED'
                              ? 'bg-rose-50 text-rose-600'
                              : 'bg-amber-50 text-amber-600',
                        ]"
                      >
                        {{ t.status === "SUCCESS" ? "Completed" : t.status }}
                      </span>
                    </td>
                    <td class="py-3 text-right font-semibold text-[#33A7F5] tabular-nums">
                      +{{ formatMinorUnits(t.amountMinor) }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div class="mt-4 flex items-center justify-between border-t border-[#F3F4F6] pt-3.5 text-[12px]">
            <span class="text-[#8A94A6]">
              Showing {{ recentSalaryTxns.length }} of {{ filteredTxns.length }} entries
            </span>
            <button
              type="button"
              class="inline-flex cursor-pointer items-center gap-0.5 font-medium text-[#33A7F5] hover:underline"
              @click="activeTab = 'LEDGER'"
            >
              <span>View Full Ledger</span>
              <ChevronRight class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      <!-- ================================================================
           MANAGE USERS TAB
           ================================================================ -->
      <section v-if="activeTab === 'USERS'" class="rounded-2xl border border-[#EBEBEB] bg-white p-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="mr-2 text-[15px] font-semibold text-[#111827]">Manage Users</h2>
            <button
              v-for="pill in [
                { id: 'ALL', label: 'All' },
                { id: 'APPROVED', label: 'Verified' },
                { id: 'PENDING', label: 'Pending KYC' },
              ] as const"
              :key="pill.id"
              type="button"
              :class="[
                'cursor-pointer rounded-full px-3 py-1 text-[11px] font-medium transition-colors',
                kycFilter === pill.id
                  ? 'bg-[#111827] text-white'
                  : 'bg-[#F3F4F6] text-[#6B7280] hover:text-[#111827]',
              ]"
              @click="kycFilter = pill.id"
            >
              {{ pill.label }}
            </button>
          </div>

          <div class="relative">
            <Search class="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#9CA3AF]" />
            <input
              v-model="userSearch"
              type="text"
              placeholder="Search user name or email"
              class="w-60 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] py-1.5 pl-8 pr-3 text-[12px] text-[#111827] placeholder-[#9CA3AF] focus:border-[#33A7F5] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div class="mt-5 overflow-x-auto">
          <table class="w-full text-left text-[12px]">
            <thead>
              <tr class="border-b border-[#F0F0F0] text-[11px] font-medium text-[#9CA3AF]">
                <th class="pb-3 pr-4">Employee</th>
                <th class="pb-3 pr-4">KYC Status</th>
                <th class="pb-3 pr-4">Salary Account</th>
                <th class="pb-3 pr-4 text-right">Balance</th>
                <th class="pb-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#F5F5F5]">
              <tr v-for="u in filteredUsers" :key="u.id" class="hover:bg-[#FAFAFA]">
                <td class="py-3.5 pr-4">
                  <p class="font-semibold text-[#111827]">{{ u.firstName }} {{ u.lastName }}</p>
                  <p class="text-[11px] text-[#8A94A6]">{{ u.email }} · {{ u.role }}</p>
                </td>
                <td class="py-3.5 pr-4">
                  <span
                    :class="[
                      'inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold',
                      u.kycStatus === 'APPROVED'
                        ? 'bg-[#ECFDF3] text-[#16A34A]'
                        : u.kycStatus === 'REJECTED'
                          ? 'bg-rose-50 text-rose-600'
                          : 'bg-amber-50 text-amber-600',
                    ]"
                  >
                    {{ formatKycLabel(u.kycStatus) }}
                  </span>
                </td>
                <td class="py-3.5 pr-4 text-[#4B5563]">
                  <span v-if="u.salaryAccount" class="font-mono text-[11px]">
                    {{ u.salaryAccount.bankName }} · {{ u.salaryAccount.accountNumber }}
                  </span>
                  <span v-else class="text-[#9CA3AF]">Not provisioned</span>
                </td>
                <td class="py-3.5 pr-4 text-right font-bold text-[#111827] tabular-nums">
                  {{ formatMinorUnits(u.salaryAccount?.balanceMinor ?? 0) }}
                </td>
                <td class="whitespace-nowrap py-3.5 text-right">
                  <button
                    v-if="u.kycStatus !== 'APPROVED'"
                    type="button"
                    class="mr-2 inline-flex cursor-pointer items-center gap-1 rounded-xl border border-emerald-200 bg-[#ECFDF3] px-3 py-1.5 text-[11px] font-semibold text-[#16A34A] hover:bg-emerald-100"
                    @click="approveKycMutation.mutate(u.id)"
                  >
                    <CheckCircle2 class="h-3.5 w-3.5" />
                    <span>Approve KYC</span>
                  </button>
                  <button
                    v-if="u.salaryAccount"
                    type="button"
                    :disabled="testPayinMutation.isPending.value"
                    class="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[#33A7F5] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#2986C4]"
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

      <!-- ================================================================
           FULL LEDGER TAB
           ================================================================ -->
      <section v-if="activeTab === 'LEDGER'" class="rounded-2xl border border-[#EBEBEB] bg-white p-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-[15px] font-semibold text-[#111827]">Platform Ledger Transactions</h2>
          <div class="relative">
            <Search class="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#9CA3AF]" />
            <input
              v-model="txSearch"
              type="text"
              placeholder="Search email, ref, or type"
              class="w-60 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] py-1.5 pl-8 pr-3 text-[12px] text-[#111827] placeholder-[#9CA3AF] focus:border-[#33A7F5] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div class="mt-5 overflow-x-auto">
          <table class="w-full text-left text-[12px]">
            <thead>
              <tr class="border-b border-[#F0F0F0] text-[11px] font-medium text-[#9CA3AF]">
                <th class="pb-3 pr-4">Date</th>
                <th class="pb-3 pr-4">User</th>
                <th class="pb-3 pr-4">Reference</th>
                <th class="pb-3 pr-4">Type</th>
                <th class="pb-3 pr-4">Status</th>
                <th class="pb-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#F5F5F5]">
              <tr v-for="t in filteredTxns" :key="t.id" class="hover:bg-[#FAFAFA]">
                <td class="py-3 pr-4 text-[#6B7280]">{{ new Date(t.createdAt).toLocaleString() }}</td>
                <td class="py-3 pr-4 font-medium text-[#111827]">{{ t.userEmail }}</td>
                <td class="py-3 pr-4 font-mono text-[11px] text-[#4B5563]">{{ t.reference }}</td>
                <td class="py-3 pr-4 text-[#4B5563]">{{ t.type }}</td>
                <td class="py-3 pr-4">
                  <span
                    :class="[
                      'inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold',
                      t.status === 'SUCCESS'
                        ? 'bg-[#ECFDF3] text-[#16A34A]'
                        : t.status === 'FAILED'
                          ? 'bg-rose-50 text-rose-600'
                          : 'bg-amber-50 text-amber-600',
                    ]"
                  >
                    {{ t.status === "SUCCESS" ? "Completed" : t.status }}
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
