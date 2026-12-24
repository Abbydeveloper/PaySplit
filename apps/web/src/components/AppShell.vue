<script setup lang="ts">
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { ArrowRight, Bell, Check, Loader2, Menu, Search, X } from "lucide-vue-next";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { accountsApi } from "@/lib/accounts.api";
import { activityApi } from "@/lib/activity.api";
import { useAuthStore } from "@/stores/auth.store";
import BrandLogo from "./BrandLogo.vue";

withDefaults(
  defineProps<{
    fullBleed?: boolean;
  }>(),
  {
    fullBleed: false,
  }
);

const auth = useAuthStore();
const router = useRouter();
const route = useRoute();
const queryClient = useQueryClient();

const profileModalOpen = ref(false);
const notificationsPopoverOpen = ref(false);
const searchModalOpen = ref(false);
const quickSearchQuery = ref("");
const mobileNavOpen = ref(false);
const confirmSignOut = ref(false);
const copiedAccount = ref(false);

const notificationsQuery = useQuery({
  queryKey: ["notifications"],
  queryFn: () => activityApi.listNotifications(),
  enabled: computed(() => auth.isAuthenticated && auth.isEmailVerified),
});

const salaryQuery = useQuery({
  queryKey: ["salary-account"],
  queryFn: () => accountsApi.getSalaryAccount(),
  enabled: computed(() => auth.isAuthenticated && auth.isEmailVerified),
});

const quickWalletsQuery = useQuery({
  queryKey: ["wallets"],
  queryFn: () => accountsApi.listWallets(),
  enabled: computed(() => searchModalOpen.value && auth.isAuthenticated),
});

const markNotificationRead = useMutation({
  mutationFn: (id: string) => activityApi.markNotificationRead(id),
  onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["notifications"] }),
});

const markAllNotificationsRead = useMutation({
  mutationFn: () => activityApi.markAllNotificationsRead(),
  onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["notifications"] }),
});

const notificationsList = computed(() => notificationsQuery.data.value?.notifications ?? []);
const unreadNotificationsList = computed(() =>
  notificationsList.value.filter((item) => !item.readAt)
);
const unreadCount = computed(() => notificationsQuery.data.value?.unreadCount ?? 0);
const salaryAccount = computed(() => salaryQuery.data.value?.salaryAccount ?? null);

const quickSearchPages = computed(() => {
  const items = [
    { label: "Dashboard", desc: "Overview, balances & cash flow", to: "/dashboard" },
    { label: "Transactions", desc: "Full history, CSV export & PDF receipts", to: "/transactions" },
    { label: "Destinations (Wallets & Beneficiaries)", desc: "Manage savings wallets & recipients", to: "/destinations" },
    { label: "Split Rules", desc: "Automate fixed & percentage salary splits", to: "/splits" },
    { label: "Analytics", desc: "Savings rate & destination breakdowns", to: "/analytics" },
    { label: "Notifications", desc: "All alerts & account updates", to: "/notifications" },
    { label: "Profile & Setting", desc: "Personal details, salary source & security", to: "/settings" },
  ];
  if (auth.user?.role === "ADMIN") {
    items.push({ label: "Admin", desc: "KYC review, test pay-in & ledger monitor", to: "/admin" });
  }
  const q = quickSearchQuery.value.trim().toLowerCase();
  if (!q) return items;
  return items.filter(
    (i) => i.label.toLowerCase().includes(q) || i.desc.toLowerCase().includes(q)
  );
});

const quickSearchWallets = computed(() => {
  const q = quickSearchQuery.value.trim().toLowerCase();
  const list = quickWalletsQuery.data.value?.wallets ?? [];
  if (!q) return list.slice(0, 4);
  return list.filter(
    (w) => w.name.toLowerCase().includes(q) || w.category.toLowerCase().includes(q)
  );
});

function navigateFromSearch(to: string) {
  searchModalOpen.value = false;
  quickSearchQuery.value = "";
  void router.push(to);
}

const fullName = computed(() => {
  const name = `${auth.user?.firstName ?? ""} ${auth.user?.lastName ?? ""}`.trim();
  return name || "Account";
});

const accountTierLabel = computed(() =>
  auth.user?.kycStatus === "APPROVED" ? "Tier 1" : "Unverified"
);

async function copyAccountNumber() {
  if (!salaryAccount.value?.accountNumber) return;
  await navigator.clipboard.writeText(salaryAccount.value.accountNumber);
  copiedAccount.value = true;
  setTimeout(() => {
    copiedAccount.value = false;
  }, 2000);
}

const navItems = computed(() => {
  const base = [
    { label: "Dashboard", to: "/dashboard" },
    { label: "Transactions", to: "/transactions" },
    { label: "Destination", to: "/destinations" },
    { label: "Split Rules", to: "/splits" },
  ];
  if (auth.user?.role === "ADMIN") {
    base.push({ label: "Admin", to: "/admin" });
  }
  return base;
});

const initials = computed(() => {
  const f = auth.user?.firstName?.[0] ?? "P";
  const l = auth.user?.lastName?.[0] ?? "S";
  return `${f}${l}`.toUpperCase();
});

const avatarUrl = computed(() => {
  const val = auth.user?.notificationPrefs?.avatarDataUrl;
  return typeof val === "string" && val.startsWith("data:image/") ? val : null;
});

function isActive(path: string): boolean {
  if (path === "/dashboard" && route.path.startsWith("/onboarding")) {
    return true;
  }
  return route.path === path || route.path.startsWith(`${path}/`);
}

const signingOut = ref(false);

async function handleLogout() {
  if (signingOut.value) return;
  signingOut.value = true;
  profileModalOpen.value = false;
  try {
    await auth.logout();
    confirmSignOut.value = false;
    await router.push("/app");
  } finally {
    signingOut.value = false;
  }
}
</script>

<template>
  <div class="min-h-screen overflow-x-hidden bg-[#FBFBFB] text-[#111827]">
    <header class="sticky top-0 z-30 border-b border-[#EBEBEB] bg-white">
      <div class="mx-auto flex h-14 max-w-[1280px] items-center justify-between px-4 sm:px-6 lg:px-8">
        <!-- Left: Brand -->
        <div class="flex items-center gap-3">
          <button
            type="button"
            class="inline-flex rounded-lg p-1.5 text-[#5F5F5F] hover:bg-[#F5F5F5] md:hidden cursor-pointer"
            aria-label="Toggle menu"
            @click="mobileNavOpen = !mobileNavOpen"
          >
            <X v-if="mobileNavOpen" class="h-5 w-5" />
            <Menu v-else class="h-5 w-5" />
          </button>
          <RouterLink to="/dashboard" class="focus:outline-none">
            <BrandLogo show-wordmark size="sm" />
          </RouterLink>
        </div>

        <!-- Center: Figma horizontal tabs with bottom blue underline -->
        <nav class="hidden md:flex h-full items-center gap-7" aria-label="Main navigation">
          <RouterLink
            v-for="item in navItems"
            :key="item.to"
            :to="item.to"
            :class="[
              'relative inline-flex h-full items-center text-[13px] transition-colors',
              isActive(item.to)
                ? 'font-semibold text-[#111827]'
                : 'font-medium text-[#7C7C7C] hover:text-[#111827]',
            ]"
          >
            <span>{{ item.label }}</span>
            <span
              v-if="isActive(item.to)"
              class="absolute inset-x-0 bottom-0 h-[2.5px] rounded-t-full bg-[#33A7F5]"
            />
          </RouterLink>
        </nav>

        <!-- Right: Bordered Bell, Bordered Search, Bordered Avatar + Clamped First Name (rounded-[12px] matching Figma) -->
        <div class="flex items-center gap-2.5">
          <button
            type="button"
            class="relative inline-flex h-9 w-9 items-center justify-center rounded-[12px] border border-[#EBEBEB] bg-white text-[#414141] hover:border-[#D7D7D7] hover:bg-[#FAFAFA] transition-colors cursor-pointer"
            aria-label="Notifications"
            @click="notificationsPopoverOpen = true"
          >
            <Bell class="h-4 w-4" :stroke-width="1.8" />
            <span
              v-if="unreadCount > 0"
              class="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#33A7F5] px-1 text-[10px] font-semibold text-white"
            >
              {{ unreadCount }}
            </span>
          </button>

          <button
            type="button"
            class="inline-flex h-9 w-9 items-center justify-center rounded-[12px] border border-[#EBEBEB] bg-white text-[#414141] hover:border-[#D7D7D7] hover:bg-[#FAFAFA] transition-colors cursor-pointer"
            aria-label="Quick search"
            title="Quick search"
            @click="searchModalOpen = true"
          >
            <Search class="h-4 w-4" :stroke-width="1.8" />
          </button>

          <button
            type="button"
            class="inline-flex h-9 items-center gap-2 rounded-[12px] border border-[#EBEBEB] bg-white px-3 hover:border-[#D7D7D7] hover:bg-[#FAFAFA] transition-colors cursor-pointer"
            :title="auth.user?.firstName || 'Account'"
            @click="profileModalOpen = true"
          >
            <img
              v-if="avatarUrl"
              :src="avatarUrl"
              :alt="fullName"
              class="h-6 w-6 shrink-0 rounded-full object-cover"
            />
            <span
              v-else
              class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#144362] text-[10.5px] font-semibold text-white"
            >
              {{ initials }}
            </span>
            <span class="hidden sm:inline max-w-[96px] truncate text-[13px] font-medium text-[#111827]">
              {{ auth.user?.firstName || "Account" }}
            </span>
          </button>
        </div>
      </div>

      <!-- Mobile drawer -->
      <div v-if="mobileNavOpen" class="border-t border-[#EBEBEB] bg-white px-4 py-3 md:hidden">
        <div class="flex flex-col gap-1">
          <RouterLink
            v-for="item in navItems"
            :key="item.to"
            :to="item.to"
            :class="[
              'rounded-xl px-3 py-2 text-sm font-medium',
              isActive(item.to) ? 'bg-[#EBF6FE] text-[#144362]' : 'text-[#5F5F5F] hover:bg-[#F5F5F5]',
            ]"
            @click="mobileNavOpen = false"
          >
            {{ item.label }}
          </RouterLink>
        </div>
      </div>
    </header>

    <main v-if="fullBleed">
      <slot />
    </main>
    <main v-else class="mx-auto max-w-[1280px] px-4 py-6 sm:px-6 lg:px-8">
      <slot />
    </main>

    <!-- Figma Profile & Account Modal (400 × 418, top-right anchored) -->
    <div
      v-if="profileModalOpen"
      class="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-[6px]"
      @click.self="profileModalOpen = false"
    >
      <div
        class="mx-auto flex w-full max-w-[1280px] justify-end px-4 py-6 sm:px-6 lg:px-8"
        @click.self="profileModalOpen = false"
      >
        <div
          class="flex max-h-[90dvh] w-full max-w-[400px] flex-col overflow-hidden rounded-[24px] bg-white shadow-[0_24px_56px_rgba(16,24,40,0.18)]"
        >
          <!-- Header (89px) -->
          <div class="flex items-center justify-between gap-3 border-b border-[#EAECF0] px-6 py-6">
            <div class="flex min-w-0 items-center gap-3.5">
              <img
                v-if="avatarUrl"
                :src="avatarUrl"
                :alt="fullName"
                class="h-[40px] w-[40px] shrink-0 rounded-full object-cover"
              />
              <span
                v-else
                class="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-[#144362] text-[14px] font-medium text-white"
              >
                {{ initials }}
              </span>
              <div class="min-w-0">
                <p class="truncate text-[22px] leading-[26px] font-semibold tracking-[-0.01em] text-black">
                  {{ fullName }}
                </p>
                <p class="mt-0.5 text-[13px] leading-[18px] font-normal text-[#8E8E93]">
                  {{ accountTierLabel }}
                </p>
              </div>
            </div>

            <button
              type="button"
              aria-label="Close profile modal"
              class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F5F5F5] hover:text-[#101828] transition-colors cursor-pointer"
              @click="profileModalOpen = false"
            >
              <X class="h-5 w-5" :stroke-width="1.8" />
            </button>
          </div>

          <!-- Account Details (220px) -->
          <div class="space-y-5 border-b border-[#EAECF0] px-6 py-6">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="text-[13px] leading-[18px] font-normal text-[#8E8E93]">Account Number:</p>
                <p
                  v-if="salaryAccount?.accountNumber"
                  class="mt-1.5 text-[30px] leading-[36px] font-semibold tracking-[-0.01em] text-black tabular-nums"
                >
                  {{ salaryAccount.accountNumber }}
                </p>
                <p v-else class="mt-1.5 text-[17px] leading-[24px] font-semibold text-[#8E8E93]">
                  Not provisioned yet
                </p>
              </div>

              <button
                v-if="salaryAccount?.accountNumber"
                type="button"
                :aria-label="copiedAccount ? 'Copied account number' : 'Copy account number'"
                class="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#119C35] hover:bg-emerald-50 transition-colors cursor-pointer"
                @click="copyAccountNumber"
              >
                <Check v-if="copiedAccount" class="h-5 w-5" :stroke-width="2.2" />
                <svg v-else class="h-[22px] w-[22px]" viewBox="0 0 24 24" fill="none">
                  <rect x="8.5" y="3.5" width="12" height="12" rx="3" fill="#119C35" />
                  <rect
                    x="3.5"
                    y="8.5"
                    width="12"
                    height="12"
                    rx="3"
                    fill="#119C35"
                    stroke="white"
                    stroke-width="1.6"
                  />
                </svg>
              </button>
            </div>

            <div>
              <p class="text-[13px] leading-[18px] font-normal text-[#8E8E93]">Account Name:</p>
              <p class="mt-1 truncate text-[17px] leading-[24px] font-semibold text-black">
                {{ salaryAccount?.accountName || fullName }}
              </p>
            </div>

            <div>
              <p class="text-[13px] leading-[18px] font-normal text-[#8E8E93]">Bank Name:</p>
              <p class="mt-1 truncate text-[17px] leading-[24px] font-semibold text-black">
                {{ salaryAccount?.bankName ? `${salaryAccount.bankName} / PaySplit` : "Providus Bank / PaySplit" }}
              </p>
            </div>
          </div>

          <!-- Actions (108px) -->
          <div class="grid grid-cols-2 gap-3 px-6 py-6">
            <button
              type="button"
              class="inline-flex h-[60px] items-center justify-center rounded-[14px] border border-[#D0D5DD] bg-white text-[16px] font-normal text-[#344054] hover:bg-[#F9FAFB] transition-colors cursor-pointer"
              @click="
                profileModalOpen = false;
                confirmSignOut = true;
              "
            >
              Log Out
            </button>
            <RouterLink
              to="/settings"
              class="inline-flex h-[60px] items-center justify-center rounded-[14px] bg-[#33A7F5] text-[16px] font-normal text-white hover:bg-[#2986C4] transition-colors"
              @click="profileModalOpen = false"
            >
              View Profile
            </RouterLink>
          </div>
        </div>
      </div>
    </div>

    <!-- Figma Sign Out Confirmation Modal (400 × 225, top-right anchored) -->
    <div
      v-if="confirmSignOut"
      class="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-[6px]"
      @click.self="!signingOut && (confirmSignOut = false)"
    >
      <div
        class="mx-auto flex w-full max-w-[1280px] justify-end px-4 py-6 sm:px-6 lg:px-8"
        @click.self="!signingOut && (confirmSignOut = false)"
      >
        <div
          class="max-h-[90dvh] w-full max-w-[400px] overflow-y-auto rounded-[24px] bg-white shadow-[0_24px_56px_rgba(16,24,40,0.18)]"
        >
          <div class="px-6 pt-7 pb-6 text-left">
            <h3 class="text-[22px] leading-[28px] font-medium tracking-[-0.01em] text-[#101828]">
              Sign out of Paysplit?
            </h3>
            <p class="mt-2.5 text-[15px] leading-[22px] font-normal text-[#475467]">
              If you sign out, you'll need to sign in again to access your account.
            </p>
          </div>

          <div class="grid grid-cols-2 gap-3 border-t border-[#EAECF0] px-6 py-6">
            <button
              type="button"
              :disabled="signingOut"
              class="inline-flex h-[60px] items-center justify-center rounded-[14px] border border-[#D0D5DD] bg-white text-[16px] font-normal text-[#344054] hover:bg-[#F9FAFB] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
              @click="confirmSignOut = false"
            >
              Cancel
            </button>
            <button
              type="button"
              :disabled="signingOut"
              class="inline-flex h-[60px] items-center justify-center gap-2 rounded-[14px] bg-[#33A7F5] text-[16px] font-normal text-white hover:bg-[#2986C4] disabled:opacity-80 disabled:cursor-not-allowed transition-colors cursor-pointer"
              @click="handleLogout"
            >
              <Loader2 v-if="signingOut" class="h-4 w-4 animate-spin" />
              <span>{{ signingOut ? "Signing out..." : "Sign out" }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Top-Right Notifications Popover -->
    <div
      v-if="notificationsPopoverOpen"
      class="fixed inset-0 z-50 overflow-y-auto bg-black/35 backdrop-blur-[4px]"
      @click.self="notificationsPopoverOpen = false"
    >
      <div
        class="mx-auto flex w-full max-w-[1280px] justify-end px-4 py-6 sm:px-6 lg:px-8"
        @click.self="notificationsPopoverOpen = false"
      >
        <div
          class="flex max-h-[85dvh] w-full max-w-[340px] flex-col overflow-hidden rounded-[16px] border border-[#EAECF0] bg-white shadow-[0_20px_48px_rgba(16,24,40,0.18)]"
        >
          <div class="flex items-center justify-between border-b border-[#EAECF0] px-4 py-3.5">
            <div class="flex items-center gap-2">
              <h3 class="text-[14px] font-semibold text-[#101828]">Notifications</h3>
              <span
                v-if="unreadCount > 0"
                class="rounded-full bg-[#EBF6FE] px-2 py-0.5 text-[11px] font-semibold text-[#33A7F5]"
              >
                {{ unreadCount }} new
              </span>
            </div>
            <div class="flex items-center gap-2">
              <button
                v-if="unreadCount > 0"
                type="button"
                class="text-[11px] font-medium text-[#33A7F5] hover:underline cursor-pointer"
                @click="markAllNotificationsRead.mutate()"
              >
                Mark all read
              </button>
              <button
                type="button"
                aria-label="Close notifications"
                class="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F5F6F8] cursor-pointer"
                @click="notificationsPopoverOpen = false"
              >
                <X class="h-4 w-4" />
              </button>
            </div>
          </div>

          <div class="max-h-[320px] divide-y divide-[#F2F4F7] overflow-y-auto">
            <div
              v-if="unreadNotificationsList.length === 0"
              class="px-4 py-9 text-center text-[12px] text-[#98A2B3]"
            >
              You're all caught up. No unread notifications.
            </div>
            <button
              v-for="item in unreadNotificationsList.slice(0, 5)"
              :key="item.id"
              type="button"
              class="flex w-full items-start gap-2.5 px-4 py-3 text-left hover:bg-[#F9FAFB] transition-colors cursor-pointer"
              @click="markNotificationRead.mutate(item.id)"
            >
              <span class="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#33A7F5]" />
              <div class="min-w-0 flex-1">
                <p class="text-[12.5px] font-semibold text-[#101828]">{{ item.title }}</p>
                <p class="mt-0.5 line-clamp-2 text-[11.5px] text-[#667085]">{{ item.body }}</p>
              </div>
            </button>
          </div>

          <div class="border-t border-[#EAECF0] px-5 py-3.5 text-center">
            <RouterLink
              to="/notifications"
              class="inline-flex items-center gap-1 text-[13px] font-semibold text-[#33A7F5] hover:underline"
              @click="notificationsPopoverOpen = false"
            >
              <span>View all notifications</span>
              <ArrowRight class="h-3.5 w-3.5" />
            </RouterLink>
          </div>
        </div>
      </div>
    </div>

    <!-- Quick Search Command Modal -->
    <div
      v-if="searchModalOpen"
      class="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-4 pt-20 backdrop-blur-[4px]"
      @click.self="searchModalOpen = false"
    >
      <div
        class="w-full max-w-[520px] overflow-hidden rounded-[20px] bg-white shadow-[0_24px_56px_rgba(16,24,40,0.2)]"
      >
        <div class="flex items-center gap-3 border-b border-[#EAECF0] px-4 py-3.5">
          <Search class="h-4 w-4 shrink-0 text-[#98A2B3]" />
          <input
            v-model="quickSearchQuery"
            type="text"
            autofocus
            placeholder="Search pages, wallets, analytics, settings..."
            class="w-full bg-transparent text-[14px] text-[#101828] placeholder-[#98A2B3] focus:outline-none"
          />
          <button
            type="button"
            aria-label="Close search"
            class="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F5F6F8] cursor-pointer"
            @click="searchModalOpen = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div class="max-h-[380px] overflow-y-auto p-3 space-y-3">
          <div v-if="quickSearchWallets.length > 0">
            <p class="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#98A2B3]">
              Wallets
            </p>
            <button
              v-for="w in quickSearchWallets"
              :key="w.id"
              type="button"
              class="flex w-full items-center justify-between rounded-[12px] px-3 py-2.5 text-left hover:bg-[#F5F8FA] cursor-pointer"
              @click="navigateFromSearch(`/destinations?wallet=${w.id}`)"
            >
              <div>
                <p class="text-[13.5px] font-medium text-[#101828]">{{ w.name }}</p>
                <p class="text-[12px] text-[#667085]">{{ w.category }}</p>
              </div>
              <ArrowRight class="h-4 w-4 text-[#98A2B3]" />
            </button>
          </div>

          <div>
            <p class="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#98A2B3]">
              Navigation
            </p>
            <div v-if="quickSearchPages.length === 0" class="px-3 py-4 text-[13px] text-[#98A2B3]">
              No matching pages found.
            </div>
            <button
              v-for="p in quickSearchPages"
              :key="p.to"
              type="button"
              class="flex w-full items-center justify-between rounded-[12px] px-3 py-2.5 text-left hover:bg-[#F5F8FA] cursor-pointer"
              @click="navigateFromSearch(p.to)"
            >
              <div>
                <p class="text-[13.5px] font-medium text-[#101828]">{{ p.label }}</p>
                <p class="text-[12px] text-[#667085]">{{ p.desc }}</p>
              </div>
              <ArrowRight class="h-4 w-4 text-[#98A2B3]" />
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
