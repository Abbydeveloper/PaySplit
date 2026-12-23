<script setup lang="ts">
import { formatMinorUnits } from "@paysplit/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  KeyRound,
  LogOut,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  UserCheck,
  Wallet,
  X,
  XCircle,
} from "lucide-vue-next";
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import BrandLogo from "@/components/BrandLogo.vue";
import {
  type AdminTransactionDto,
  type AdminUserDto,
  activityApi,
} from "@/lib/activity.api";
import { ApiError } from "@/lib/api";
import { authApi } from "@/lib/auth.api";
import { useAuthStore } from "@/stores/auth.store";

const auth = useAuthStore();
const router = useRouter();
const queryClient = useQueryClient();

type AdminTab = "OVERVIEW" | "USERS" | "LEDGER" | "SETTINGS";
const activeTab = ref<AdminTab>("OVERVIEW");

const bannerError = ref<string | null>(null);
const bannerSuccess = ref<string | null>(null);

// Filters & pagination
const userSearch = ref("");
const txSearch = ref("");
const kycFilter = ref<"ALL" | "APPROVED" | "PENDING" | "REJECTED">("ALL");
const txStatusFilter = ref<"ALL" | "SUCCESS" | "PENDING" | "FAILED">("ALL");
const usersPage = ref(1);
const ledgerPage = ref(1);
const PAGE_SIZE = 10;

// Modals & drawers
const profileMenuOpen = ref(false);
const selectedUserId = ref<string | null>(null);
const selectedTxn = ref<AdminTransactionDto | null>(null);
const payinModalUser = ref<AdminUserDto | null>(null);
const payinAmountNaira = ref("600000");
const rejectKycUser = ref<{ id: string; name: string } | null>(null);
const rejectReason = ref("");

// Admin Settings state
const adminFirstName = ref(auth.user?.firstName ?? "");
const adminLastName = ref(auth.user?.lastName ?? "");
const currentPassword = ref("");
const newPassword = ref("");
const confirmNewPassword = ref("");
const settingsSaving = ref(false);
const passwordSaving = ref(false);
const signingOut = ref(false);

watch([userSearch, kycFilter], () => {
  usersPage.value = 1;
});
watch([txSearch, txStatusFilter], () => {
  ledgerPage.value = 1;
});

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

const failedPayoutsQuery = useQuery({
  queryKey: ["admin-failed-payouts"],
  queryFn: () => activityApi.adminFailedPayouts(),
});

const userDetailQuery = useQuery({
  queryKey: computed(() => ["admin-user-detail", selectedUserId.value]),
  queryFn: () => activityApi.adminUserDetail(selectedUserId.value!),
  enabled: computed(() => Boolean(selectedUserId.value)),
});

const allUsers = computed(() => usersQuery.data.value?.users ?? []);
const allTxns = computed(() => txnsQuery.data.value?.transactions ?? []);
const failedPayouts = computed(() => failedPayoutsQuery.data.value?.failedPayouts ?? []);
const userDetail = computed(() => userDetailQuery.data.value?.user ?? null);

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

const initials = computed(() => {
  const f = auth.user?.firstName?.[0] ?? "A";
  const l = auth.user?.lastName?.[0] ?? "D";
  return `${f}${l}`.toUpperCase();
});

const totalUsersCount = computed(
  () => overviewQuery.data.value?.overview.totalUsers ?? allUsers.value.length
);
const verifiedUsersCount = computed(
  () => overviewQuery.data.value?.overview.kycApprovedUsers ?? 0
);
const pendingUsersCount = computed(() =>
  Math.max(0, totalUsersCount.value - verifiedUsersCount.value)
);
const verificationRatePct = computed(() =>
  totalUsersCount.value <= 0
    ? 0
    : Math.round((verifiedUsersCount.value / totalUsersCount.value) * 100)
);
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
  } else if (kycFilter.value === "REJECTED") {
    rows = rows.filter((u) => u.kycStatus === "REJECTED");
  } else if (kycFilter.value === "PENDING") {
    rows = rows.filter((u) => u.kycStatus !== "APPROVED" && u.kycStatus !== "REJECTED");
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

const usersTotalPages = computed(() =>
  Math.max(1, Math.ceil(filteredUsers.value.length / PAGE_SIZE))
);
const paginatedUsers = computed(() => {
  const start = (usersPage.value - 1) * PAGE_SIZE;
  return filteredUsers.value.slice(start, start + PAGE_SIZE);
});

const filteredTxns = computed(() => {
  let rows = allTxns.value;
  if (txStatusFilter.value !== "ALL") {
    rows = rows.filter((t) => t.status === txStatusFilter.value);
  }
  if (txSearch.value.trim()) {
    const q = txSearch.value.trim().toLowerCase();
    rows = rows.filter(
      (t) =>
        t.userEmail.toLowerCase().includes(q) ||
        t.reference.toLowerCase().includes(q) ||
        t.type.toLowerCase().includes(q)
    );
  }
  return rows;
});

const ledgerTotalPages = computed(() =>
  Math.max(1, Math.ceil(filteredTxns.value.length / PAGE_SIZE))
);
const paginatedTxns = computed(() => {
  const start = (ledgerPage.value - 1) * PAGE_SIZE;
  return filteredTxns.value.slice(start, start + PAGE_SIZE);
});

const recentUsers = computed(() => filteredUsers.value.slice(0, 7));
const recentSalaryTxns = computed(() => filteredTxns.value.slice(0, 7));

function showSuccess(msg: string) {
  bannerError.value = null;
  bannerSuccess.value = msg;
}
function showError(err: unknown, fallback: string) {
  bannerSuccess.value = null;
  bannerError.value = err instanceof ApiError ? err.message : fallback;
}

async function invalidateAdminData() {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["admin-overview"] }),
    queryClient.invalidateQueries({ queryKey: ["admin-users"] }),
    queryClient.invalidateQueries({ queryKey: ["admin-transactions"] }),
    queryClient.invalidateQueries({ queryKey: ["admin-failed-payouts"] }),
    ...(selectedUserId.value
      ? [queryClient.invalidateQueries({ queryKey: ["admin-user-detail", selectedUserId.value] })]
      : []),
  ]);
}

const testPayinMutation = useMutation({
  mutationFn: (payload: { userId: string; amountMinor: number }) =>
    activityApi.adminTestPayin({
      userId: payload.userId,
      amountMinor: payload.amountMinor,
      triggerAutoSplit: true,
    }),
  onSuccess: async (res) => {
    payinModalUser.value = null;
    showSuccess(
      `Test salary pay-in credited (${res.deposit.providerReference}) and auto-split triggered.`
    );
    await invalidateAdminData();
  },
  onError: (err) => showError(err, "Test pay-in failed."),
});

const kycOverrideMutation = useMutation({
  mutationFn: (payload: { userId: string; status: "APPROVED" | "REJECTED"; reason?: string }) =>
    activityApi.adminKycOverride(payload.userId, payload.status, payload.reason),
  onSuccess: async (_res, vars) => {
    rejectKycUser.value = null;
    rejectReason.value = "";
    showSuccess(
      vars.status === "APPROVED"
        ? "User KYC approved (audit logged)."
        : "User KYC rejected (audit logged)."
    );
    await invalidateAdminData();
  },
  onError: (err) => showError(err, "KYC status update failed."),
});

const retryPayoutMutation = useMutation({
  mutationFn: (itemId: string) => activityApi.adminRetryFailedPayout(itemId),
  onSuccess: async (res) => {
    showSuccess(`Payout retry initiated (status: ${res.item.status}, attempt #${res.item.retryCount}).`);
    await invalidateAdminData();
  },
  onError: (err) => showError(err, "Unable to retry failed payout."),
});

function confirmTestPayin() {
  if (!payinModalUser.value) return;
  const naira = Number(payinAmountNaira.value);
  if (!Number.isFinite(naira) || naira < 100) {
    bannerError.value = "Enter a valid salary amount of at least ₦100.";
    return;
  }
  testPayinMutation.mutate({
    userId: payinModalUser.value.id,
    amountMinor: Math.round(naira * 100),
  });
}

function submitRejectKyc() {
  if (!rejectKycUser.value) return;
  kycOverrideMutation.mutate({
    userId: rejectKycUser.value.id,
    status: "REJECTED",
    reason: rejectReason.value.trim() || "Rejected by administrator review",
  });
}

async function saveAdminProfile() {
  settingsSaving.value = true;
  try {
    const res = await authApi.updateProfile({
      firstName: adminFirstName.value.trim(),
      lastName: adminLastName.value.trim(),
    });
    auth.user = res.user;
    showSuccess("Admin profile updated.");
  } catch (err) {
    showError(err, "Failed to update admin profile.");
  } finally {
    settingsSaving.value = false;
  }
}

async function submitAdminPasswordChange() {
  if (newPassword.value.length < 8) {
    bannerError.value = "New password must be at least 8 characters.";
    return;
  }
  if (newPassword.value !== confirmNewPassword.value) {
    bannerError.value = "New password and confirmation do not match.";
    return;
  }
  passwordSaving.value = true;
  try {
    await authApi.changePassword({
      currentPassword: currentPassword.value,
      newPassword: newPassword.value,
      confirmPassword: confirmNewPassword.value,
    });
    currentPassword.value = "";
    newPassword.value = "";
    confirmNewPassword.value = "";
    showSuccess("Admin password changed successfully.");
  } catch (err) {
    showError(err, "Failed to change admin password.");
  } finally {
    passwordSaving.value = false;
  }
}

async function handleAdminLogout() {
  if (signingOut.value) return;
  signingOut.value = true;
  profileMenuOpen.value = false;
  try {
    await auth.logout();
    await router.push("/admin/login");
  } finally {
    signingOut.value = false;
  }
}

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
  <div class="min-h-screen bg-[#FAFAFA] text-[#111827]">
    <!-- Dedicated Admin-Only Navigation Header -->
    <header class="sticky top-0 z-30 border-b border-[#EBEBEB] bg-white">
      <div class="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-5 sm:px-8">
        <div class="flex items-center gap-3">
          <button
            type="button"
            class="cursor-pointer focus:outline-none"
            @click="activeTab = 'OVERVIEW'"
          >
            <BrandLogo show-wordmark size="sm" />
          </button>
          <span class="rounded-full bg-[#EBF6FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#144362]">
            Admin
          </span>
        </div>

        <nav class="hidden items-center gap-1 md:flex" aria-label="Admin Navigation">
          <button
            v-for="tab in [
              { id: 'OVERVIEW', label: 'Dashboard' },
              { id: 'USERS', label: 'Manage Users' },
              { id: 'LEDGER', label: 'Full Ledger' },
              { id: 'SETTINGS', label: 'Settings' },
            ] as const"
            :key="tab.id"
            type="button"
            :class="[
              'relative inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13px] font-medium transition-colors',
              activeTab === tab.id
                ? 'bg-[#111827] text-white'
                : 'text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]',
            ]"
            @click="activeTab = tab.id"
          >
            <span>{{ tab.label }}</span>
            <span
              v-if="tab.id === 'LEDGER' && failedPayouts.length > 0"
              class="rounded-full bg-rose-500 px-1.5 py-0.2 text-[10px] font-bold text-white"
            >
              {{ failedPayouts.length }}
            </span>
          </button>
        </nav>

        <!-- Admin Profile Dropdown -->
        <div class="relative">
          <button
            type="button"
            class="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#EBEBEB] bg-white px-2.5 py-1.5 text-left transition-colors hover:bg-[#F9FAFB]"
            @click="profileMenuOpen = !profileMenuOpen"
          >
            <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-[#144362] text-[12px] font-semibold text-white">
              {{ initials }}
            </span>
            <div class="hidden sm:block">
              <p class="text-[12px] font-semibold leading-tight text-[#111827]">
                {{ auth.user?.firstName }} {{ auth.user?.lastName }}
              </p>
              <p class="text-[10px] text-[#8A94A6]">Administrator</p>
            </div>
          </button>

          <div
            v-if="profileMenuOpen"
            class="absolute right-0 mt-2 w-56 rounded-2xl border border-[#EBEBEB] bg-white p-2 shadow-lg"
          >
            <div class="border-b border-[#F3F4F6] px-3 py-2.5">
              <p class="text-[13px] font-semibold text-[#111827]">
                {{ auth.user?.firstName }} {{ auth.user?.lastName }}
              </p>
              <p class="truncate text-[11px] text-[#8A94A6]">{{ auth.user?.email }}</p>
            </div>
            <button
              type="button"
              class="mt-1 flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] text-[#374151] hover:bg-[#F3F4F6]"
              @click="
                activeTab = 'SETTINGS';
                profileMenuOpen = false;
              "
            >
              <Settings class="h-4 w-4 text-[#6B7280]" />
              <span>Admin Settings</span>
            </button>
            <button
              type="button"
              :disabled="signingOut"
              class="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] text-rose-600 hover:bg-rose-50"
              @click="handleAdminLogout"
            >
              <LogOut class="h-4 w-4" />
              <span>{{ signingOut ? "Signing out..." : "Sign Out" }}</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Mobile Admin Nav Strip -->
      <div class="flex items-center gap-1 overflow-x-auto border-t border-[#F3F4F6] px-4 py-2 md:hidden">
        <button
          v-for="tab in [
            { id: 'OVERVIEW', label: 'Dashboard' },
            { id: 'USERS', label: 'Manage Users' },
            { id: 'LEDGER', label: 'Full Ledger' },
            { id: 'SETTINGS', label: 'Settings' },
          ] as const"
          :key="tab.id"
          type="button"
          :class="[
            'shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-[12px] font-medium',
            activeTab === tab.id ? 'bg-[#111827] text-white' : 'text-[#6B7280]',
          ]"
          @click="activeTab = tab.id"
        >
          {{ tab.label }}
        </button>
      </div>
    </header>

    <main class="mx-auto max-w-[1280px] space-y-6 px-5 py-7 sm:px-8">
      <!-- Top Admin Greeting -->
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 class="text-[24px] font-semibold tracking-tight text-[#111827]">
            {{ greetingText }}, {{ auth.user?.firstName || "Admin" }}!
          </h1>
          <p class="mt-1 text-[13px] text-[#8A94A6]">{{ formattedToday }}</p>
        </div>

        <button
          type="button"
          class="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#EBEBEB] bg-white px-3.5 py-2 text-[12px] font-medium text-[#374151] hover:bg-[#F9FAFB]"
          @click="invalidateAdminData"
        >
          <RefreshCw class="h-3.5 w-3.5" />
          <span>Refresh Data</span>
        </button>
      </div>

      <!-- Status Banners -->
      <div
        v-if="bannerError"
        role="alert"
        class="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[12px] font-medium text-rose-700"
      >
        <span>{{ bannerError }}</span>
        <button type="button" class="cursor-pointer p-1" @click="bannerError = null">
          <X class="h-3.5 w-3.5" />
        </button>
      </div>
      <div
        v-if="bannerSuccess"
        class="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[12px] font-medium text-emerald-700"
      >
        <span>{{ bannerSuccess }}</span>
        <button type="button" class="cursor-pointer p-1" @click="bannerSuccess = null">
          <X class="h-3.5 w-3.5" />
        </button>
      </div>

      <!-- 4 Soft Ice-Blue Figma KPI Cards (Shown on Overview / Users / Ledger) -->
      <section v-if="activeTab !== 'SETTINGS'" class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
           OVERVIEW TAB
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
                  <tr v-if="recentUsers.length === 0">
                    <td colspan="4" class="py-8 text-center text-[12px] text-[#9CA3AF]">
                      No matching users found.
                    </td>
                  </tr>
                  <tr
                    v-for="u in recentUsers"
                    :key="u.id"
                    class="cursor-pointer hover:bg-[#FAFAFA]"
                    @click="selectedUserId = u.id"
                  >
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
                        title="Inspect user details"
                        class="inline-flex cursor-pointer items-center justify-center rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                        @click.stop="selectedUserId = u.id"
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
                  <tr v-if="recentSalaryTxns.length === 0">
                    <td colspan="4" class="py-8 text-center text-[12px] text-[#9CA3AF]">
                      No matching transactions found.
                    </td>
                  </tr>
                  <tr
                    v-for="t in recentSalaryTxns"
                    :key="t.id"
                    class="cursor-pointer hover:bg-[#FAFAFA]"
                    @click="selectedTxn = t"
                  >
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
                { id: 'REJECTED', label: 'Rejected' },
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
              <tr v-if="paginatedUsers.length === 0">
                <td colspan="5" class="py-10 text-center text-[13px] text-[#9CA3AF]">
                  No users match the selected filter.
                </td>
              </tr>
              <tr v-for="u in paginatedUsers" :key="u.id" class="hover:bg-[#FAFAFA]">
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
                    type="button"
                    title="View user details"
                    class="mr-1.5 inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#374151] hover:bg-[#F3F4F6]"
                    @click="selectedUserId = u.id"
                  >
                    <Eye class="h-3.5 w-3.5" />
                    <span>Details</span>
                  </button>
                  <button
                    v-if="u.kycStatus !== 'APPROVED'"
                    type="button"
                    class="mr-1.5 inline-flex cursor-pointer items-center gap-1 rounded-xl border border-emerald-200 bg-[#ECFDF3] px-2.5 py-1.5 text-[11px] font-semibold text-[#16A34A] hover:bg-emerald-100"
                    @click="kycOverrideMutation.mutate({ userId: u.id, status: 'APPROVED' })"
                  >
                    <CheckCircle2 class="h-3.5 w-3.5" />
                    <span>Approve</span>
                  </button>
                  <button
                    v-if="u.kycStatus !== 'REJECTED' && u.role !== 'ADMIN'"
                    type="button"
                    class="mr-1.5 inline-flex cursor-pointer items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-100"
                    @click="rejectKycUser = { id: u.id, name: `${u.firstName} ${u.lastName}` }"
                  >
                    <XCircle class="h-3.5 w-3.5" />
                    <span>Reject</span>
                  </button>
                  <button
                    v-if="u.salaryAccount"
                    type="button"
                    class="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[#33A7F5] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#2986C4]"
                    @click="payinModalUser = u"
                  >
                    <Send class="h-3.5 w-3.5" />
                    <span>Test Salary</span>
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Pagination -->
        <div class="mt-4 flex items-center justify-between border-t border-[#F3F4F6] pt-4 text-[12px] text-[#6B7280]">
          <span>Page {{ usersPage }} of {{ usersTotalPages }} ({{ filteredUsers.length }} total)</span>
          <div class="flex items-center gap-2">
            <button
              type="button"
              :disabled="usersPage <= 1"
              class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E5E7EB] px-2.5 py-1 hover:bg-[#F3F4F6] disabled:cursor-not-allowed disabled:opacity-40"
              @click="usersPage--"
            >
              <ChevronLeft class="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              :disabled="usersPage >= usersTotalPages"
              class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E5E7EB] px-2.5 py-1 hover:bg-[#F3F4F6] disabled:cursor-not-allowed disabled:opacity-40"
              @click="usersPage++"
            >
              Next
              <ChevronRight class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      <!-- ================================================================
           FULL LEDGER & FAILED PAYOUTS TAB
           ================================================================ -->
      <section v-if="activeTab === 'LEDGER'" class="space-y-5">
        <!-- Failed Payouts Queue -->
        <div class="rounded-2xl border border-[#EBEBEB] bg-white p-6">
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-2">
              <AlertTriangle class="h-4 w-4 text-amber-500" />
              <h2 class="text-[15px] font-semibold text-[#111827]">
                Failed Payouts Queue ({{ failedPayouts.length }})
              </h2>
            </div>
            <span class="text-[12px] text-[#8A94A6]">Idempotent retry with audit logging</span>
          </div>

          <div v-if="failedPayouts.length === 0" class="mt-4 rounded-xl bg-[#F9FAFB] px-4 py-5 text-center text-[13px] text-[#6B7280]">
            All beneficiary payouts are healthy — no failed items require retry.
          </div>

          <div v-else class="mt-4 overflow-x-auto">
            <table class="w-full text-left text-[12px]">
              <thead>
                <tr class="border-b border-[#F0F0F0] text-[11px] font-medium text-[#9CA3AF]">
                  <th class="pb-3 pr-4">User</th>
                  <th class="pb-3 pr-4">Rule / Ref</th>
                  <th class="pb-3 pr-4">Reason</th>
                  <th class="pb-3 pr-4 text-right">Amount</th>
                  <th class="pb-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#F5F5F5]">
                <tr v-for="item in failedPayouts" :key="item.id">
                  <td class="py-3 pr-4">
                    <p class="font-semibold text-[#111827]">{{ item.userName }}</p>
                    <p class="text-[11px] text-[#8A94A6]">{{ item.userEmail }}</p>
                  </td>
                  <td class="py-3 pr-4">
                    <p class="font-medium text-[#111827]">{{ item.ruleName }}</p>
                    <p class="font-mono text-[11px] text-[#8A94A6]">{{ item.executionReference }}</p>
                  </td>
                  <td class="py-3 pr-4 text-rose-600">{{ item.failureReason }}</td>
                  <td class="py-3 pr-4 text-right font-bold tabular-nums">
                    {{ formatMinorUnits(item.requestedAmountMinor) }}
                  </td>
                  <td class="py-3 text-right">
                    <button
                      type="button"
                      :disabled="retryPayoutMutation.isPending.value"
                      class="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[#111827] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1F2937] disabled:opacity-50"
                      @click="retryPayoutMutation.mutate(item.id)"
                    >
                      <RefreshCw class="h-3 w-3" />
                      <span>Retry (#{{ item.retryCount + 1 }})</span>
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Full Platform Ledger Table -->
        <div class="rounded-2xl border border-[#EBEBEB] bg-white p-6">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="mr-2 text-[15px] font-semibold text-[#111827]">Platform Ledger Transactions</h2>
              <button
                v-for="pill in [
                  { id: 'ALL', label: 'All' },
                  { id: 'SUCCESS', label: 'Completed' },
                  { id: 'PENDING', label: 'Pending' },
                  { id: 'FAILED', label: 'Failed' },
                ] as const"
                :key="pill.id"
                type="button"
                :class="[
                  'cursor-pointer rounded-full px-3 py-1 text-[11px] font-medium transition-colors',
                  txStatusFilter === pill.id
                    ? 'bg-[#111827] text-white'
                    : 'bg-[#F3F4F6] text-[#6B7280] hover:text-[#111827]',
                ]"
                @click="txStatusFilter = pill.id"
              >
                {{ pill.label }}
              </button>
            </div>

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
                <tr v-if="paginatedTxns.length === 0">
                  <td colspan="6" class="py-10 text-center text-[13px] text-[#9CA3AF]">
                    No transactions match your search.
                  </td>
                </tr>
                <tr
                  v-for="t in paginatedTxns"
                  :key="t.id"
                  class="cursor-pointer hover:bg-[#FAFAFA]"
                  @click="selectedTxn = t"
                >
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

          <div class="mt-4 flex items-center justify-between border-t border-[#F3F4F6] pt-4 text-[12px] text-[#6B7280]">
            <span>Page {{ ledgerPage }} of {{ ledgerTotalPages }} ({{ filteredTxns.length }} total)</span>
            <div class="flex items-center gap-2">
              <button
                type="button"
                :disabled="ledgerPage <= 1"
                class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E5E7EB] px-2.5 py-1 hover:bg-[#F3F4F6] disabled:cursor-not-allowed disabled:opacity-40"
                @click="ledgerPage--"
              >
                <ChevronLeft class="h-3.5 w-3.5" />
                Prev
              </button>
              <button
                type="button"
                :disabled="ledgerPage >= ledgerTotalPages"
                class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E5E7EB] px-2.5 py-1 hover:bg-[#F3F4F6] disabled:cursor-not-allowed disabled:opacity-40"
                @click="ledgerPage++"
              >
                Next
                <ChevronRight class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- ================================================================
           ADMIN SETTINGS TAB
           ================================================================ -->
      <section v-if="activeTab === 'SETTINGS'" class="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <!-- Left Security Summary Card -->
        <div class="space-y-4">
          <div class="rounded-2xl border border-[#E7F2FC] bg-gradient-to-b from-[#F4F9FE] to-white p-6">
            <div class="flex items-center gap-3">
              <div class="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#144362] text-[15px] font-bold text-white">
                {{ initials }}
              </div>
              <div>
                <p class="text-[15px] font-semibold text-[#111827]">
                  {{ auth.user?.firstName }} {{ auth.user?.lastName }}
                </p>
                <p class="text-[12px] text-[#6B7280]">{{ auth.user?.email }}</p>
              </div>
            </div>
            <div class="mt-5 space-y-2.5 border-t border-[#E7F2FC] pt-4 text-[12px]">
              <div class="flex items-center justify-between">
                <span class="text-[#6B7280]">Role</span>
                <span class="rounded-full bg-[#144362] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  ADMIN
                </span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-[#6B7280]">Admin RBAC</span>
                <span class="inline-flex items-center gap-1 font-medium text-[#16A34A]">
                  <ShieldCheck class="h-3.5 w-3.5" /> Enforced
                </span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-[#6B7280]">Audit Logging</span>
                <span class="font-medium text-[#16A34A]">Active</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Right Forms: Admin Profile & Password -->
        <div class="space-y-6 lg:col-span-2">
          <form
            class="rounded-2xl border border-[#EBEBEB] bg-white p-6"
            @submit.prevent="saveAdminProfile"
          >
            <div class="flex items-center gap-2">
              <UserCheck class="h-4 w-4 text-[#33A7F5]" />
              <h2 class="text-[15px] font-semibold text-[#111827]">Admin Profile Details</h2>
            </div>
            <div class="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label class="block text-[12px] font-medium text-[#4B5563]">First Name</label>
                <input
                  v-model="adminFirstName"
                  type="text"
                  required
                  class="mt-1.5 h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-[13px] focus:border-[#33A7F5] focus:outline-none"
                />
              </div>
              <div>
                <label class="block text-[12px] font-medium text-[#4B5563]">Last Name</label>
                <input
                  v-model="adminLastName"
                  type="text"
                  required
                  class="mt-1.5 h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-[13px] focus:border-[#33A7F5] focus:outline-none"
                />
              </div>
              <div class="sm:col-span-2">
                <label class="block text-[12px] font-medium text-[#4B5563]">Admin Email</label>
                <input
                  :value="auth.user?.email"
                  type="email"
                  disabled
                  class="mt-1.5 h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-[13px] text-[#6B7280]"
                />
              </div>
            </div>
            <div class="mt-5 flex justify-end">
              <button
                type="submit"
                :disabled="settingsSaving"
                class="cursor-pointer rounded-xl bg-[#33A7F5] px-5 py-2.5 text-[13px] font-medium text-white hover:bg-[#2986C4] disabled:opacity-60"
              >
                {{ settingsSaving ? "Saving..." : "Save Profile" }}
              </button>
            </div>
          </form>

          <form
            class="rounded-2xl border border-[#EBEBEB] bg-white p-6"
            @submit.prevent="submitAdminPasswordChange"
          >
            <div class="flex items-center gap-2">
              <KeyRound class="h-4 w-4 text-[#33A7F5]" />
              <h2 class="text-[15px] font-semibold text-[#111827]">Change Admin Password</h2>
            </div>
            <div class="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div class="sm:col-span-2">
                <label class="block text-[12px] font-medium text-[#4B5563]">Current Password</label>
                <input
                  v-model="currentPassword"
                  type="password"
                  required
                  class="mt-1.5 h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-[13px] focus:border-[#33A7F5] focus:outline-none"
                />
              </div>
              <div>
                <label class="block text-[12px] font-medium text-[#4B5563]">New Password</label>
                <input
                  v-model="newPassword"
                  type="password"
                  required
                  class="mt-1.5 h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-[13px] focus:border-[#33A7F5] focus:outline-none"
                />
              </div>
              <div>
                <label class="block text-[12px] font-medium text-[#4B5563]">Confirm New Password</label>
                <input
                  v-model="confirmNewPassword"
                  type="password"
                  required
                  class="mt-1.5 h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-[13px] focus:border-[#33A7F5] focus:outline-none"
                />
              </div>
            </div>
            <div class="mt-5 flex justify-end">
              <button
                type="submit"
                :disabled="passwordSaving"
                class="cursor-pointer rounded-xl bg-[#111827] px-5 py-2.5 text-[13px] font-medium text-white hover:bg-[#1F2937] disabled:opacity-60"
              >
                {{ passwordSaving ? "Updating..." : "Update Password" }}
              </button>
            </div>
          </form>
        </div>
      </section>
    </main>

    <!-- ================================================================
         USER DETAIL DRAWER
         ================================================================ -->
    <div
      v-if="selectedUserId"
      class="fixed inset-0 z-50 flex justify-end bg-black/40"
      @click.self="selectedUserId = null"
    >
      <div class="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
        <div class="flex items-center justify-between border-b border-[#EBEBEB] px-6 py-4">
          <h3 class="text-[16px] font-semibold text-[#111827]">User Details</h3>
          <button
            type="button"
            class="cursor-pointer rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F3F4F6]"
            @click="selectedUserId = null"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div v-if="userDetailQuery.isLoading.value" class="p-6 text-[13px] text-[#6B7280]">
          Loading user details...
        </div>

        <div v-else-if="userDetail" class="flex-1 space-y-5 overflow-y-auto p-6 text-[13px]">
          <div class="rounded-2xl border border-[#E7F2FC] bg-[#F4F9FE] p-4">
            <div class="flex items-start justify-between gap-2">
              <div>
                <p class="text-[16px] font-semibold text-[#111827]">
                  {{ userDetail.firstName }} {{ userDetail.lastName }}
                </p>
                <p class="text-[12px] text-[#6B7280]">{{ userDetail.email }}</p>
              </div>
              <span
                :class="[
                  'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                  userDetail.kycStatus === 'APPROVED'
                    ? 'bg-[#ECFDF3] text-[#16A34A]'
                    : userDetail.kycStatus === 'REJECTED'
                      ? 'bg-rose-50 text-rose-600'
                      : 'bg-amber-50 text-amber-600',
                ]"
              >
                {{ formatKycLabel(userDetail.kycStatus) }}
              </span>
            </div>

            <div class="mt-4 flex flex-wrap gap-2">
              <button
                v-if="userDetail.kycStatus !== 'APPROVED'"
                type="button"
                class="cursor-pointer rounded-xl bg-[#16A34A] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-emerald-700"
                @click="kycOverrideMutation.mutate({ userId: userDetail.id, status: 'APPROVED' })"
              >
                Approve KYC
              </button>
              <button
                v-if="userDetail.kycStatus !== 'REJECTED' && userDetail.role !== 'ADMIN'"
                type="button"
                class="cursor-pointer rounded-xl bg-rose-600 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-rose-700"
                @click="
                  rejectKycUser = {
                    id: userDetail.id,
                    name: `${userDetail.firstName} ${userDetail.lastName}`,
                  }
                "
              >
                Reject KYC
              </button>
              <button
                v-if="userDetail.salaryAccount"
                type="button"
                class="cursor-pointer rounded-xl bg-[#33A7F5] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#2986C4]"
                @click="
                  payinModalUser = allUsers.find((x) => x.id === userDetail?.id) ?? null
                "
              >
                Send Test Salary
              </button>
            </div>
          </div>

          <div class="rounded-xl border border-[#EBEBEB] p-4">
            <h4 class="text-[12px] font-semibold uppercase tracking-wide text-[#8A94A6]">
              Dedicated Salary Account
            </h4>
            <div v-if="userDetail.salaryAccount" class="mt-2.5 space-y-1">
              <p class="font-semibold text-[#111827]">
                {{ userDetail.salaryAccount.bankName }} · {{ userDetail.salaryAccount.accountNumber }}
              </p>
              <p class="text-[12px] text-[#6B7280]">{{ userDetail.salaryAccount.accountName }}</p>
              <p class="pt-1 text-[16px] font-bold text-[#33A7F5] tabular-nums">
                {{ formatMinorUnits(userDetail.salaryAccount.balanceMinor) }}
              </p>
            </div>
            <p v-else class="mt-2 text-[12px] text-[#9CA3AF]">Not provisioned yet.</p>
          </div>

          <div class="rounded-xl border border-[#EBEBEB] p-4">
            <h4 class="text-[12px] font-semibold uppercase tracking-wide text-[#8A94A6]">
              Wallets ({{ userDetail.wallets.length }})
            </h4>
            <ul v-if="userDetail.wallets.length > 0" class="mt-2.5 divide-y divide-[#F3F4F6]">
              <li
                v-for="w in userDetail.wallets"
                :key="w.id"
                class="flex items-center justify-between py-2"
              >
                <span>{{ w.name }} <span class="text-[11px] text-[#8A94A6]">({{ w.category }})</span></span>
                <span class="font-semibold tabular-nums">{{ formatMinorUnits(w.balanceMinor) }}</span>
              </li>
            </ul>
            <p v-else class="mt-2 text-[12px] text-[#9CA3AF]">No wallets created.</p>
          </div>

          <div class="rounded-xl border border-[#EBEBEB] p-4">
            <h4 class="text-[12px] font-semibold uppercase tracking-wide text-[#8A94A6]">
              Split Rules ({{ userDetail.splitRules.length }}) & Beneficiaries ({{ userDetail.beneficiaries.length }})
            </h4>
            <ul v-if="userDetail.splitRules.length > 0" class="mt-2.5 divide-y divide-[#F3F4F6]">
              <li
                v-for="r in userDetail.splitRules"
                :key="r.id"
                class="flex items-center justify-between py-2"
              >
                <span>{{ r.name }}</span>
                <span class="text-[12px] font-medium text-[#4B5563]">
                  {{
                    r.allocationType === "PERCENTAGE"
                      ? `${r.allocationValue / 100}%`
                      : formatMinorUnits(r.allocationValue)
                  }}
                </span>
              </li>
            </ul>
            <p v-else class="mt-2 text-[12px] text-[#9CA3AF]">No split rules configured.</p>
          </div>
        </div>
      </div>
    </div>

    <!-- ================================================================
         TRANSACTION DETAIL MODAL
         ================================================================ -->
    <div
      v-if="selectedTxn"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      @click.self="selectedTxn = null"
    >
      <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <div class="flex items-center justify-between">
          <h3 class="text-[16px] font-semibold text-[#111827]">Ledger Transaction Details</h3>
          <button
            type="button"
            class="cursor-pointer rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F3F4F6]"
            @click="selectedTxn = null"
          >
            <X class="h-4 w-4" />
          </button>
        </div>
        <div class="mt-4 space-y-3 text-[13px]">
          <div class="rounded-xl bg-[#F4F9FE] p-4 text-center">
            <p class="text-[11px] font-medium text-[#6B7280]">Amount</p>
            <p class="mt-1 text-[24px] font-bold text-[#111827] tabular-nums">
              {{ formatMinorUnits(selectedTxn.amountMinor) }}
            </p>
          </div>
          <div class="flex justify-between border-b border-[#F3F4F6] py-2">
            <span class="text-[#6B7280]">Reference</span>
            <span class="font-mono text-[12px] font-medium">{{ selectedTxn.reference }}</span>
          </div>
          <div class="flex justify-between border-b border-[#F3F4F6] py-2">
            <span class="text-[#6B7280]">User</span>
            <span class="font-medium">{{ selectedTxn.userEmail }}</span>
          </div>
          <div class="flex justify-between border-b border-[#F3F4F6] py-2">
            <span class="text-[#6B7280]">Route</span>
            <span class="font-medium">{{ selectedTxn.sourceLabel }} → {{ selectedTxn.destinationLabel }}</span>
          </div>
          <div class="flex justify-between border-b border-[#F3F4F6] py-2">
            <span class="text-[#6B7280]">Type / Status</span>
            <span class="font-medium">{{ selectedTxn.type }} · {{ selectedTxn.status }}</span>
          </div>
          <div class="flex justify-between py-2">
            <span class="text-[#6B7280]">Date</span>
            <span class="font-medium">{{ new Date(selectedTxn.createdAt).toLocaleString() }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- ================================================================
         SEND TEST SALARY CONFIRMATION MODAL
         ================================================================ -->
    <div
      v-if="payinModalUser"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      @click.self="payinModalUser = null"
    >
      <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <div class="flex items-center justify-between">
          <h3 class="text-[16px] font-semibold text-[#111827]">Confirm Test Salary Pay-In</h3>
          <button
            type="button"
            class="cursor-pointer rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F3F4F6]"
            @click="payinModalUser = null"
          >
            <X class="h-4 w-4" />
          </button>
        </div>
        <p class="mt-2 text-[13px] text-[#6B7280]">
          Credit <strong>{{ payinModalUser.firstName }} {{ payinModalUser.lastName }}</strong>
          ({{ payinModalUser.email }}) and trigger automatic salary split rules.
        </p>
        <div class="mt-4">
          <label class="block text-[12px] font-medium text-[#4B5563]">Salary Amount (₦ NGN)</label>
          <input
            v-model="payinAmountNaira"
            type="number"
            min="100"
            class="mt-1.5 h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-[14px] font-semibold tabular-nums focus:border-[#33A7F5] focus:outline-none"
          />
        </div>
        <div class="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            class="cursor-pointer rounded-xl border border-[#E5E7EB] px-4 py-2 text-[13px] font-medium text-[#374151] hover:bg-[#F3F4F6]"
            @click="payinModalUser = null"
          >
            Cancel
          </button>
          <button
            type="button"
            :disabled="testPayinMutation.isPending.value"
            class="cursor-pointer rounded-xl bg-[#33A7F5] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#2986C4] disabled:opacity-60"
            @click="confirmTestPayin"
          >
            {{ testPayinMutation.isPending.value ? "Crediting..." : "Confirm & Credit" }}
          </button>
        </div>
      </div>
    </div>

    <!-- ================================================================
         REJECT KYC MODAL
         ================================================================ -->
    <div
      v-if="rejectKycUser"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      @click.self="rejectKycUser = null"
    >
      <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <div class="flex items-center justify-between">
          <h3 class="text-[16px] font-semibold text-[#111827]">Reject KYC Verification</h3>
          <button
            type="button"
            class="cursor-pointer rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F3F4F6]"
            @click="rejectKycUser = null"
          >
            <X class="h-4 w-4" />
          </button>
        </div>
        <p class="mt-2 text-[13px] text-[#6B7280]">
          Provide an optional compliance reason for rejecting <strong>{{ rejectKycUser.name }}</strong>.
        </p>
        <textarea
          v-model="rejectReason"
          rows="3"
          placeholder="e.g. BVN name mismatch or blurred selfie"
          class="mt-4 w-full rounded-xl border border-[#E5E7EB] p-3 text-[13px] focus:border-[#33A7F5] focus:outline-none"
        />
        <div class="mt-5 flex justify-end gap-2.5">
          <button
            type="button"
            class="cursor-pointer rounded-xl border border-[#E5E7EB] px-4 py-2 text-[13px] font-medium text-[#374151] hover:bg-[#F3F4F6]"
            @click="rejectKycUser = null"
          >
            Cancel
          </button>
          <button
            type="button"
            :disabled="kycOverrideMutation.isPending.value"
            class="cursor-pointer rounded-xl bg-rose-600 px-4 py-2 text-[13px] font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            @click="submitRejectKyc"
          >
            {{ kycOverrideMutation.isPending.value ? "Rejecting..." : "Confirm Rejection" }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
