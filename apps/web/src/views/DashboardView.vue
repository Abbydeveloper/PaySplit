<script setup lang="ts">
import { formatMinorUnits } from "@paysplit/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import {
  ArrowRight,
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Plus,
  Search,
  ShieldCheck,
  Upload,
  Wallet,
  X,
} from "lucide-vue-next";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import AppShell from "@/components/AppShell.vue";
import CompleteOnboardingModal from "@/components/CompleteOnboardingModal.vue";
import { accountsApi } from "@/lib/accounts.api";
import { activityApi, type TransactionDto } from "@/lib/activity.api";
import { splitsApi } from "@/lib/splits.api";
import { useAuthStore } from "@/stores/auth.store";

const auth = useAuthStore();
const queryClient = useQueryClient();

const provisionError = ref("");
const provisionMutation = useMutation({
  mutationFn: () => accountsApi.provisionSalaryAccount(),
  onSuccess: async () => {
    provisionError.value = "";
    await queryClient.invalidateQueries({ queryKey: ["salary-account"] });
  },
  onError: (err) => {
    provisionError.value =
      err instanceof Error ? err.message : "Could not provision salary account. Try again.";
  },
});

const hideBalance = ref(false);
const showAccountModal = ref(false);
const showOnboardingModal = ref(false);
const copiedAccount = ref(false);
const activitySearch = ref("");
const activityFilter = ref<"ALL" | "WALLET" | "BENEFICIARY">("ALL");

const salaryQuery = useQuery({
  queryKey: ["salary-account"],
  queryFn: () => accountsApi.getSalaryAccount(),
});

const walletsQuery = useQuery({
  queryKey: ["wallets"],
  queryFn: () => accountsApi.listWallets(),
});

const rulesQuery = useQuery({
  queryKey: ["split-rules"],
  queryFn: () => splitsApi.listRules(),
});

const transactionsQuery = useQuery({
  queryKey: ["transactions", "dashboard"],
  queryFn: () => activityApi.listTransactions({ limit: 8 }),
});

const notificationsQuery = useQuery({
  queryKey: ["notifications"],
  queryFn: () => activityApi.listNotifications(),
});

const greeting = computed(() => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
});

const todayFormatted = computed(() =>
  new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date())
);

const salaryAccount = computed(() => salaryQuery.data.value?.salaryAccount ?? null);
const salaryBalanceMinor = computed(() => Number(salaryAccount.value?.balanceMinor ?? "0"));
const wallets = computed(() => walletsQuery.data.value?.wallets ?? []);
const rules = computed(() => rulesQuery.data.value?.rules ?? []);
const activeRules = computed(() => rules.value.filter((r) => r.status === "ACTIVE"));
const recentTransactions = computed(() => transactionsQuery.data.value?.transactions ?? []);
const sliderNotifications = computed(() =>
  (notificationsQuery.data.value?.notifications ?? [])
    .filter((item) => !item.readAt)
    .slice(0, 5)
);
const activeNotificationIndex = ref(0);
const notificationSliderPaused = ref(false);
let notificationTouchStartX: number | null = null;
let notificationTimer: ReturnType<typeof setInterval> | null = null;

watch(
  () => sliderNotifications.value.length,
  (len) => {
    if (len === 0) {
      activeNotificationIndex.value = 0;
    } else if (activeNotificationIndex.value >= len) {
      activeNotificationIndex.value = 0;
    }
  }
);

const activeNotification = computed(
  () => sliderNotifications.value[activeNotificationIndex.value] ?? null
);

function prevNotification() {
  const len = sliderNotifications.value.length;
  if (len <= 1) return;
  activeNotificationIndex.value = (activeNotificationIndex.value - 1 + len) % len;
}

function nextNotification() {
  const len = sliderNotifications.value.length;
  if (len <= 1) return;
  activeNotificationIndex.value = (activeNotificationIndex.value + 1) % len;
}

function onNotificationTouchStart(e: TouchEvent) {
  notificationTouchStartX = e.changedTouches[0]?.clientX ?? null;
}

function onNotificationTouchEnd(e: TouchEvent) {
  if (notificationTouchStartX === null) return;
  const endX = e.changedTouches[0]?.clientX ?? notificationTouchStartX;
  const delta = endX - notificationTouchStartX;
  notificationTouchStartX = null;
  if (Math.abs(delta) < 30) return;
  if (delta < 0) nextNotification();
  else prevNotification();
}

onMounted(() => {
  notificationTimer = setInterval(() => {
    if (!notificationSliderPaused.value && sliderNotifications.value.length > 1) {
      nextNotification();
    }
  }, 6000);
});

onBeforeUnmount(() => {
  if (notificationTimer) clearInterval(notificationTimer);
});

const totalWalletsMinor = computed(() =>
  wallets.value.reduce((acc, w) => acc + Number(w.balanceMinor), 0)
);

const walletAllocatedMinor = computed(() => {
  const base = salaryBalanceMinor.value;
  return activeRules.value
    .filter((r) => r.destinationType === "WALLET")
    .reduce((sum, r) => {
      if (r.allocationMethod === "FIXED") return sum + Number(r.allocationValue);
      return sum + Math.floor((base * Number(r.allocationValue)) / 10000);
    }, 0);
});

const beneficiaryAllocatedMinor = computed(() => {
  const base = salaryBalanceMinor.value;
  return activeRules.value
    .filter((r) => r.destinationType === "BENEFICIARY")
    .reduce((sum, r) => {
      if (r.allocationMethod === "FIXED") return sum + Number(r.allocationValue);
      return sum + Math.floor((base * Number(r.allocationValue)) / 10000);
    }, 0);
});

const totalAllocatedMinor = computed(
  () => walletAllocatedMinor.value + beneficiaryAllocatedMinor.value
);

const remainingMinor = computed(() =>
  Math.max(0, salaryBalanceMinor.value - totalAllocatedMinor.value)
);

// SVG Donut geometry (r=54, circumference=339.29)
const donutCirc = 2 * Math.PI * 54;
const donutSegments = computed(() => {
  const total = Math.max(salaryBalanceMinor.value, totalAllocatedMinor.value, 1);
  const walletLen = (walletAllocatedMinor.value / total) * donutCirc;
  const benefLen = (beneficiaryAllocatedMinor.value / total) * donutCirc;
  return {
    walletDash: `${walletLen} ${donutCirc}`,
    benefDash: `${benefLen} ${donutCirc}`,
    benefOffset: -walletLen,
  };
});

const nextPaydayLabel = computed(() => {
  const day = auth.user?.expectedSalaryDay;
  if (!day) return "—";
  const now = new Date();
  let target = new Date(now.getFullYear(), now.getMonth(), Math.min(day, 28));
  if (target <= now) {
    target = new Date(now.getFullYear(), now.getMonth() + 1, Math.min(day, 28));
  }
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(target);
});

const onboardingIncomplete = computed(
  () => !auth.isKycApproved || wallets.value.length === 0 || rules.value.length === 0
);

const maskedSalaryNumber = computed(() => {
  const num = salaryAccount.value?.accountNumber;
  if (!num) return "No dedicated account yet";
  return `*****${num.slice(-4)} ${salaryAccount.value?.accountName ?? ""}`;
});

const filteredActivity = computed(() => {
  return recentTransactions.value.filter((t) => {
    if (activityFilter.value === "WALLET" && t.type !== "WALLET_ALLOCATION" && t.type !== "WALLET_TO_SALARY") {
      return false;
    }
    if (activityFilter.value === "BENEFICIARY" && t.type !== "BENEFICIARY_TRANSFER") {
      return false;
    }
    if (activitySearch.value.trim()) {
      const q = activitySearch.value.trim().toLowerCase();
      return (
        t.destinationLabel.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.reference.toLowerCase().includes(q)
      );
    }
    return true;
  });
});

const walletColors = [
  "bg-emerald-500",
  "bg-[#FF9538]",
  "bg-violet-500",
  "bg-[#33A7F5]",
  "bg-rose-500",
];

function formatNgn(minor: number | string) {
  return formatMinorUnits(Number(minor), "NGN");
}

function formatDateShort(iso: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(iso));
}

async function copyAccountNumber() {
  if (!salaryAccount.value) return;
  await navigator.clipboard.writeText(salaryAccount.value.accountNumber);
  copiedAccount.value = true;
  setTimeout(() => (copiedAccount.value = false), 2000);
}

async function exportCsv() {
  await activityApi.downloadStatementCsv();
}

const selectedActivityTx = ref<TransactionDto | null>(null);
const cashFlowRange = ref<"CURRENT" | "3M" | "6M">("6M");
const cashFlowMonths = computed(() => {
  if (cashFlowRange.value === "CURRENT") return ["Wk 1", "Wk 2", "Wk 3", "Wk 4"];
  if (cashFlowRange.value === "3M") return ["Oct", "Nov", "Dec"];
  return ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
});
</script>

<template>
  <AppShell full-bleed>
    <!-- Full-bleed Figma Dark Navy Hero -->
    <section class="ps-hero-bg text-white">
      <div
        class="mx-auto flex max-w-[1280px] flex-col gap-5 px-4 py-7 sm:px-6 lg:min-h-[168px] lg:flex-row lg:items-center lg:justify-between lg:px-8"
      >
        <!-- Left Greeting -->
        <div class="min-w-0 max-w-full lg:max-w-[360px]">
          <h1
            class="flex items-baseline text-2xl font-medium tracking-tight text-white sm:text-[26px]"
            :title="`${greeting}, ${auth.user?.firstName || 'there'}!`"
          >
            <span class="shrink-0">{{ greeting }},&nbsp;</span>
            <span class="min-w-0 truncate max-w-[140px] sm:max-w-[180px]">
              {{ auth.user?.firstName || "there" }}
            </span>
            <span class="shrink-0">!</span>
          </h1>
          <p class="mt-1 text-xs text-slate-400">{{ todayFormatted }}</p>
        </div>

        <!-- Center Glass Notification Card (only shown when unread notifications exist; compact Figma width) -->
        <div
          v-if="sliderNotifications.length > 0"
          class="w-full max-w-[310px] rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-3 backdrop-blur-md"
          @mouseenter="notificationSliderPaused = true"
          @mouseleave="notificationSliderPaused = false"
          @touchstart.passive="onNotificationTouchStart"
          @touchend.passive="onNotificationTouchEnd"
        >
          <div class="flex items-center justify-between text-[11px]">
            <span class="inline-flex items-center gap-1.5 font-medium text-slate-300">
              <Bell class="h-3.5 w-3.5 text-[#33A7F5]" />
              <span>{{ activeNotification?.title || "Notification" }}</span>
              <span
                v-if="activeNotification && !activeNotification.readAt"
                class="h-1.5 w-1.5 rounded-full bg-[#33A7F5]"
                aria-label="Unread"
              />
            </span>
            <RouterLink
              to="/notifications"
              class="inline-flex shrink-0 items-center gap-0.5 font-medium text-[#33A7F5] hover:text-[#5CB9F7]"
            >
              View more
              <ChevronRight class="h-3 w-3" />
            </RouterLink>
          </div>
          <p class="mt-2 min-h-[38px] line-clamp-2 text-xs leading-relaxed text-slate-200">
            {{
              activeNotification?.body ||
              "Welcome to Paysplit — complete onboarding to activate your dedicated salary account and automated split rules."
            }}
          </p>
          <div class="mt-3 flex items-center justify-between gap-2">
            <button
              v-if="sliderNotifications.length > 1"
              type="button"
              aria-label="Previous notification"
              class="inline-flex h-5 w-5 items-center justify-center rounded-full text-white/55 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              @click="prevNotification"
            >
              <ChevronLeft class="h-3.5 w-3.5" />
            </button>
            <span v-else class="w-5" />

            <div class="flex items-center justify-center gap-1.5">
              <template v-if="sliderNotifications.length > 0">
                <button
                  v-for="(item, idx) in sliderNotifications"
                  :key="item.id"
                  type="button"
                  :aria-label="`Show notification ${idx + 1} of ${sliderNotifications.length}`"
                  :class="[
                    'h-1.5 rounded-full transition-all cursor-pointer',
                    idx === activeNotificationIndex
                      ? 'w-5 bg-[#33A7F5]'
                      : 'w-1.5 bg-white/25 hover:bg-white/50',
                  ]"
                  @click="activeNotificationIndex = idx"
                />
              </template>
              <span v-else class="h-1.5 w-5 rounded-full bg-[#33A7F5]" />
            </div>

            <button
              v-if="sliderNotifications.length > 1"
              type="button"
              aria-label="Next notification"
              class="inline-flex h-5 w-5 items-center justify-center rounded-full text-white/55 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              @click="nextNotification"
            >
              <ChevronRight class="h-3.5 w-3.5" />
            </button>
            <span v-else class="w-5" />
          </div>
        </div>

        <!-- Right Hero Actions -->
        <div class="flex flex-wrap items-center gap-3 sm:gap-3.5 self-start lg:self-center">
          <button
            type="button"
            class="inline-flex h-[48px] sm:h-[58px] items-center justify-center gap-2.5 rounded-[14px] border border-white/25 bg-[#0B1622]/65 px-5 sm:px-6 text-[13.5px] sm:text-[14px] font-medium text-white backdrop-blur-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_8px_24px_rgba(0,0,0,0.45)] hover:bg-white/10 transition-colors cursor-pointer"
            @click="exportCsv"
          >
            <span>Export</span>
            <Upload class="h-[18px] w-[18px]" :stroke-width="1.8" />
          </button>
          <RouterLink
            to="/destinations"
            class="inline-flex h-[48px] sm:h-[58px] items-center justify-center gap-2.5 rounded-[14px] border border-white/20 bg-[#33A7F5] px-5 sm:px-7 text-[13.5px] sm:text-[14px] font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_8px_24px_rgba(51,167,245,0.38)] hover:bg-[#2986C4] transition-colors"
          >
            <Plus class="h-[18px] w-[18px]" :stroke-width="2" />
            <span>Create Wallet</span>
          </RouterLink>
        </div>
      </div>
    </section>

    <!-- Main Dashboard Container -->
    <div class="mx-auto max-w-[1280px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <!-- Complete Onboarding Banner (when incomplete) -->
      <section
        v-if="onboardingIncomplete"
        class="flex flex-col gap-4 rounded-2xl border border-[#D6EDFD] bg-[#F2F7FB] px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div class="flex items-center gap-3.5">
          <span
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF6FE] text-[#33A7F5]"
          >
            <ShieldCheck class="h-5 w-5" />
          </span>
          <div>
            <h2 class="text-sm font-semibold text-[#111827]">Complete Onboarding</h2>
            <p class="mt-0.5 text-xs text-[#5F5F5F]">
              Verify your account to unlock automated salary splitting and get your dedicated collection account number.
            </p>
          </div>
        </div>
        <button
          type="button"
          class="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#33A7F5] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#2986C4] transition-colors cursor-pointer"
          @click="showOnboardingModal = true"
        >
          <span>Complete Onboarding</span>
          <ArrowRight class="h-3.5 w-3.5" />
        </button>
      </section>

      <CompleteOnboardingModal
        :open="showOnboardingModal"
        :has-wallets="wallets.length > 0"
        :has-rules="rules.length > 0"
        @close="showOnboardingModal = false"
      />

      <!-- 4-Column KPI Row (exact Figma structure) -->
      <section class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <!-- Col 1: Salary Account Balance -->
        <div class="flex flex-col justify-between rounded-2xl bg-white p-3.5 sm:p-5 border border-[#F0F0F0]">
          <p class="text-xs font-medium text-[#7C7C7C]">Salary Account Balance</p>
          <div class="mt-2 flex items-center gap-2">
            <p class="text-[20px] sm:text-[28px] font-bold tracking-tight text-[#111827] tabular-nums">
              {{ hideBalance ? "₦••••••" : formatNgn(salaryBalanceMinor) }}
            </p>
            <button
              type="button"
              class="rounded-full p-1 text-[#7C7C7C] hover:bg-[#F5F5F5] hover:text-[#111827] cursor-pointer"
              aria-label="Toggle balance visibility"
              @click="hideBalance = !hideBalance"
            >
              <EyeOff v-if="hideBalance" class="h-4 w-4" />
              <Eye v-else class="h-4 w-4" />
            </button>
          </div>
          <div class="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
            <span class="font-mono text-[#7C7C7C]">{{ maskedSalaryNumber }}</span>
            <button
              v-if="salaryAccount"
              type="button"
              class="font-medium text-[#33A7F5] hover:underline cursor-pointer"
              @click="showAccountModal = true"
            >
              View Account Details
            </button>
            <button
              v-else-if="auth.user?.kycStatus === 'APPROVED'"
              type="button"
              :disabled="provisionMutation.isPending.value"
              class="font-medium text-[#33A7F5] hover:underline disabled:opacity-60 cursor-pointer"
              @click="provisionMutation.mutate()"
            >
              {{ provisionMutation.isPending.value ? "Provisioning..." : "Provision Account" }}
            </button>
            <RouterLink
              v-else
              to="/kyc"
              class="font-medium text-[#33A7F5] hover:underline"
            >
              Verify KYC
            </RouterLink>
          </div>
          <p v-if="provisionError" class="mt-1 text-[11px] text-rose-500">
            {{ provisionError }}
          </p>
        </div>

        <!-- Col 2: Split Allocation -->
        <RouterLink
          to="/splits"
          class="group flex flex-col justify-between rounded-2xl bg-[#F4F8FB] p-5 transition-colors hover:bg-[#EBF6FE]/80"
        >
          <div class="flex items-center justify-between">
            <p class="text-xs font-medium text-[#5F5F5F]">Split Allocation</p>
            <ChevronRight class="h-4 w-4 text-[#9A9A9A] transition-transform group-hover:translate-x-0.5" />
          </div>
          <p class="mt-2 text-2xl font-bold text-[#111827] tabular-nums">
            {{ formatNgn(totalAllocatedMinor) }}
          </p>
          <p class="mt-3 text-[11px] text-[#7C7C7C]">
            {{ activeRules.length > 0 ? `${activeRules.length} active split rule${activeRules.length === 1 ? "" : "s"}` : "No set rule" }}
          </p>
        </RouterLink>

        <!-- Col 3: Total In Wallets -->
        <RouterLink
          to="/destinations"
          class="group flex flex-col justify-between rounded-2xl bg-[#F4F8FB] p-5 transition-colors hover:bg-[#EBF6FE]/80"
        >
          <div class="flex items-center justify-between">
            <p class="text-xs font-medium text-[#5F5F5F]">Total In Wallets</p>
            <ChevronRight class="h-4 w-4 text-[#9A9A9A] transition-transform group-hover:translate-x-0.5" />
          </div>
          <p class="mt-2 text-2xl font-bold text-[#111827] tabular-nums">
            {{ formatNgn(totalWalletsMinor) }}
          </p>
          <div class="mt-3 flex items-center justify-between text-[11px] text-[#7C7C7C]">
            <span>Active wallets</span>
            <span class="font-medium text-[#111827]">
              {{ wallets.length > 0 ? `${wallets.length} active` : "No wallet created" }}
            </span>
          </div>
        </RouterLink>

        <!-- Col 4: Expected Next Split Run -->
        <RouterLink
          to="/splits"
          class="group flex flex-col justify-between rounded-2xl bg-[#F4F8FB] p-5 transition-colors hover:bg-[#EBF6FE]/80"
        >
          <div class="flex items-center justify-between">
            <p class="text-xs font-medium text-[#5F5F5F]">Expected Next Split Run</p>
            <ChevronRight class="h-4 w-4 text-[#9A9A9A] transition-transform group-hover:translate-x-0.5" />
          </div>
          <p class="mt-2 text-2xl font-bold text-[#111827]">{{ nextPaydayLabel }}</p>
          <div class="mt-3 flex items-center justify-between text-[11px]">
            <span class="text-[#7C7C7C]">Fund Status</span>
            <span
              :class="[
                'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                salaryBalanceMinor > 0
                  ? 'bg-emerald-50 text-[#34C759]'
                  : 'bg-rose-50 text-rose-500',
              ]"
            >
              {{ salaryBalanceMinor > 0 ? "Ready" : "Unavailable" }}
            </span>
          </div>
        </RouterLink>
      </section>

      <!-- Middle Row: Cash Flow Chart (8 cols) + Salary Partition Donut (4 cols) -->
      <section class="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <!-- Left: Salary Allocation & Split Cash Flow -->
        <div class="rounded-2xl border border-[#EBEBEB] bg-white p-5 lg:col-span-8">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="text-sm font-semibold text-[#111827]">
                Salary Allocation &amp; Split Cash Flow
              </h2>
              <div class="mt-1 flex items-baseline gap-2">
                <span class="text-2xl font-bold text-[#111827] tabular-nums">
                  {{ formatNgn(salaryBalanceMinor) }}
                </span>
                <span class="text-[11px] font-medium text-[#34C759]">
                  {{ activeRules.length }} rules active
                </span>
              </div>
            </div>
            <div class="flex items-center gap-4 text-xs text-[#5F5F5F]">
              <span class="inline-flex items-center gap-1.5">
                <span class="h-2 w-2 rounded-full bg-[#33A7F5]" />
                Wallets
              </span>
              <span class="inline-flex items-center gap-1.5">
                <span class="h-2 w-2 rounded-full bg-[#111827]" />
                Beneficiaries
              </span>
              <select
                v-model="cashFlowRange"
                aria-label="Cash flow timeframe"
                class="rounded-lg border border-[#EBEBEB] bg-[#FBFBFB] px-2.5 py-1 text-[11px] font-medium text-[#414141] focus:border-[#33A7F5] focus:outline-none cursor-pointer"
              >
                <option value="6M">Last 6 Months</option>
                <option value="3M">Last 3 Months</option>
                <option value="CURRENT">Current Cycle</option>
              </select>
              <RouterLink
                to="/analytics"
                class="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#33A7F5] hover:underline"
              >
                Analytics
                <ChevronRight class="h-3 w-3" />
              </RouterLink>
            </div>
          </div>

          <!-- Clean Figma-style baseline bar chart -->
          <div class="mt-6">
            <div class="relative flex h-44 items-end justify-between gap-3 border-b border-dashed border-[#E1E1E1] px-2 pb-2">
              <div
                v-for="(month, idx) in cashFlowMonths"
                :key="month"
                class="flex flex-1 flex-col items-center gap-1.5"
              >
                <div class="flex w-full max-w-[34px] flex-col justify-end overflow-hidden rounded-t-lg bg-[#F5F8FA]" style="height: 132px">
                  <div
                    v-if="idx === cashFlowMonths.length - 1 && totalAllocatedMinor > 0"
                    class="w-full bg-[#33A7F5] transition-all"
                    :style="{
                      height: `${Math.min(75, Math.max(18, Math.round((walletAllocatedMinor / Math.max(salaryBalanceMinor, 1)) * 100)))}%`,
                    }"
                  />
                  <div
                    v-if="idx === cashFlowMonths.length - 1 && beneficiaryAllocatedMinor > 0"
                    class="w-full bg-[#111827] transition-all"
                    :style="{
                      height: `${Math.min(50, Math.max(12, Math.round((beneficiaryAllocatedMinor / Math.max(salaryBalanceMinor, 1)) * 100)))}%`,
                    }"
                  />
                </div>
              </div>
            </div>
            <div class="mt-2 flex items-center justify-between px-2 text-[11px] text-[#9A9A9A]">
              <span v-for="month in cashFlowMonths" :key="month" class="flex-1 text-center">
                {{ month }}
              </span>
            </div>
          </div>
        </div>

        <!-- Right: Salary Partition Donut -->
        <div class="flex flex-col justify-between rounded-2xl border border-[#EBEBEB] bg-white p-5 lg:col-span-4">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-semibold text-[#111827]">Salary Partition</h2>
            <RouterLink
              to="/splits"
              class="inline-flex items-center gap-0.5 text-xs font-medium text-[#33A7F5] hover:underline"
            >
              See rules
              <ChevronRight class="h-3.5 w-3.5" />
            </RouterLink>
          </div>

          <!-- SVG Donut Chart -->
          <div class="my-4 flex items-center justify-center">
            <div class="relative flex h-40 w-40 items-center justify-center">
              <svg class="h-full w-full -rotate-90" viewBox="0 0 132 132">
                <circle
                  cx="66"
                  cy="66"
                  r="54"
                  fill="none"
                  stroke="#EBF0F5"
                  stroke-width="11"
                />
                <circle
                  cx="66"
                  cy="66"
                  r="54"
                  fill="none"
                  stroke="#33A7F5"
                  stroke-width="11"
                  stroke-linecap="round"
                  :stroke-dasharray="donutSegments.walletDash"
                />
                <circle
                  cx="66"
                  cy="66"
                  r="54"
                  fill="none"
                  stroke="#111827"
                  stroke-width="11"
                  stroke-linecap="round"
                  :stroke-dasharray="donutSegments.benefDash"
                  :stroke-dashoffset="donutSegments.benefOffset"
                />
              </svg>
              <div class="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span class="text-[10px] font-medium text-[#7C7C7C]">Salary Remaining</span>
                <span class="mt-0.5 text-base font-bold text-[#111827] tabular-nums">
                  {{ formatNgn(remainingMinor) }}
                </span>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3 border-t border-[#F2F2F2] pt-3">
            <RouterLink
              to="/destinations"
              class="flex items-center justify-between rounded-xl bg-[#F7F9FB] px-3 py-2.5 hover:bg-[#EBF6FE]/70 transition-colors"
            >
              <div>
                <p class="text-xs font-bold text-[#111827] tabular-nums">
                  {{ formatNgn(walletAllocatedMinor) }}
                </p>
                <p class="text-[11px] text-[#7C7C7C]">Wallets</p>
              </div>
              <ChevronRight class="h-3.5 w-3.5 text-[#9A9A9A]" />
            </RouterLink>
            <RouterLink
              to="/destinations?tab=beneficiaries"
              class="flex items-center justify-between rounded-xl bg-[#F7F9FB] px-3 py-2.5 hover:bg-[#EBF6FE]/70 transition-colors"
            >
              <div>
                <p class="text-xs font-bold text-[#111827] tabular-nums">
                  {{ formatNgn(beneficiaryAllocatedMinor) }}
                </p>
                <p class="text-[11px] text-[#7C7C7C]">Beneficiaries</p>
              </div>
              <ChevronRight class="h-3.5 w-3.5 text-[#9A9A9A]" />
            </RouterLink>
          </div>
        </div>
      </section>

      <!-- Bottom Row: Recent Activity & Splits (8 cols) + Wallets Card (4 cols) -->
      <section class="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <!-- Left: Recent Activity & Splits -->
        <div class="rounded-2xl border border-[#EBEBEB] bg-white p-5 lg:col-span-8">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h2 class="text-sm font-semibold text-[#111827]">Recent Activity &amp; Splits</h2>
            <div class="flex flex-wrap items-center gap-2">
              <div class="relative">
                <Search class="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#9A9A9A]" />
                <input
                  v-model="activitySearch"
                  type="text"
                  placeholder="Search"
                  class="w-40 rounded-lg border border-[#E6E6E6] bg-[#FBFBFB] py-1.5 pl-8 pr-3 text-xs text-[#111827] placeholder-[#9A9A9A] focus:border-[#33A7F5] focus:outline-none"
                />
              </div>
              <div class="inline-flex rounded-lg border border-[#EBEBEB] bg-[#F7F7F7] p-0.5 text-[11px]">
                <button
                  v-for="tab in [
                    { id: 'ALL', label: 'All Transactions' },
                    { id: 'WALLET', label: 'Wallets' },
                    { id: 'BENEFICIARY', label: 'Beneficiaries' },
                  ] as const"
                  :key="tab.id"
                  type="button"
                  :class="[
                    'rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer',
                    activityFilter === tab.id
                      ? 'bg-white text-[#111827] shadow-xs'
                      : 'text-[#7C7C7C] hover:text-[#111827]',
                  ]"
                  @click="activityFilter = tab.id"
                >
                  {{ tab.label }}
                </button>
              </div>
            </div>
          </div>

          <div v-if="filteredActivity.length === 0" class="py-12 text-center">
            <p class="text-sm font-medium text-[#414141]">No activity yet</p>
            <p class="mt-1 text-xs text-[#9A9A9A]">Activities will be displayed here.</p>
          </div>

          <div v-else class="mt-4 overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead>
                <tr class="border-b border-[#F0F0F0] text-[11px] font-medium text-[#9A9A9A]">
                  <th class="pb-2.5 pr-3">Destination / Rule</th>
                  <th class="pb-2.5 pr-3">Category</th>
                  <th class="pb-2.5 pr-3">Date</th>
                  <th class="pb-2.5 pr-3">Status</th>
                  <th class="pb-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#F5F5F5]">
                <tr
                  v-for="tx in filteredActivity"
                  :key="tx.id"
                  class="hover:bg-[#FBFBFB] transition-colors cursor-pointer"
                  @click="selectedActivityTx = tx"
                >
                  <td class="py-3 pr-3 font-medium text-[#111827]">
                    {{ tx.destinationLabel }}
                  </td>
                  <td class="py-3 pr-3">
                    <span class="rounded-md bg-[#F5F5F5] px-2 py-0.5 text-[11px] text-[#5F5F5F]">
                      {{ tx.type.replace(/_/g, " ") }}
                    </span>
                  </td>
                  <td class="py-3 pr-3 text-[#7C7C7C]">{{ formatDateShort(tx.createdAt) }}</td>
                  <td class="py-3 pr-3">
                    <span
                      :class="[
                        'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                        tx.status === 'SUCCESS'
                          ? 'bg-emerald-50 text-[#34C759]'
                          : tx.status === 'FAILED'
                            ? 'bg-rose-50 text-rose-600'
                            : 'bg-amber-50 text-amber-600',
                      ]"
                    >
                      {{ tx.status === "SUCCESS" ? "Success" : tx.status }}
                    </span>
                  </td>
                  <td
                    :class="[
                      'py-3 text-right font-semibold tabular-nums',
                      tx.type === 'SALARY_IN'
                        ? 'text-[#34C759]'
                        : tx.type === 'BENEFICIARY_TRANSFER'
                          ? 'text-rose-500'
                          : 'text-[#33A7F5]',
                    ]"
                  >
                    {{ tx.type === "SALARY_IN" ? "+" : "-" }}{{ formatNgn(tx.amountMinor) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Right: Wallets -->
        <div class="flex flex-col justify-between rounded-2xl border border-[#EBEBEB] bg-white p-5 lg:col-span-4">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-semibold text-[#111827]">Wallets</h2>
            <RouterLink to="/destinations" class="text-[#9A9A9A] hover:text-[#111827]">
              <ChevronRight class="h-4 w-4" />
            </RouterLink>
          </div>

          <div v-if="wallets.length === 0" class="flex flex-1 flex-col items-center justify-center py-10 text-center">
            <p class="text-sm font-semibold text-[#111827]">No wallet yet</p>
            <p class="mt-1 max-w-[200px] text-xs text-[#9A9A9A]">
              You have no wallet to display yet. Create a wallet to start saving.
            </p>
            <RouterLink
              to="/destinations"
              class="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#33A7F5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2986C4]"
            >
              Create Wallet
            </RouterLink>
          </div>

          <div v-else class="mt-4 space-y-2.5 flex-1">
            <RouterLink
              v-for="(w, idx) in wallets.slice(0, 4)"
              :key="w.id"
              :to="`/destinations?wallet=${w.id}`"
              class="flex items-center justify-between rounded-xl border border-[#F2F2F2] bg-[#FBFBFB] px-3 py-2.5 hover:border-[#D6EDFD] hover:bg-[#F2F7FB] transition-colors"
            >
              <div class="flex items-center gap-3 min-w-0">
                <span
                  :class="[
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white',
                    walletColors[idx % walletColors.length],
                  ]"
                >
                  <Wallet class="h-4 w-4" />
                </span>
                <div class="min-w-0">
                  <p class="truncate text-xs font-semibold text-[#111827]">{{ w.name }}</p>
                  <p class="text-[11px] text-[#9A9A9A]">
                    {{ w.targetAmountMinor ? `Target: ${formatNgn(w.targetAmountMinor)}` : "Savings wallet" }}
                  </p>
                </div>
              </div>
              <span class="text-xs font-bold text-[#111827] tabular-nums">
                {{ formatNgn(w.balanceMinor) }}
              </span>
            </RouterLink>
          </div>
        </div>
      </section>
    </div>

    <!-- Figma Account Details Modal -->
    <div
      v-if="showAccountModal && salaryAccount"
      class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-[2px]"
      @click.self="showAccountModal = false"
    >
      <div class="max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-semibold text-[#111827]">Dedicated Salary Account</h3>
          <button
            type="button"
            class="rounded-lg p-1 text-[#7C7C7C] hover:bg-[#F5F5F5] cursor-pointer"
            @click="showAccountModal = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>
        <div class="mt-4 rounded-xl bg-[#F4F8FB] p-4">
          <p class="text-[11px] text-[#7C7C7C]">Account Number</p>
          <div class="mt-1 flex items-center justify-between">
            <span class="font-mono text-xl font-bold tracking-wider text-[#111827]">
              {{ salaryAccount.accountNumber }}
            </span>
            <button
              type="button"
              class="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-[#33A7F5] shadow-xs hover:bg-[#EBF6FE] cursor-pointer"
              @click="copyAccountNumber"
            >
              <Check v-if="copiedAccount" class="h-3.5 w-3.5 text-[#34C759]" />
              <Copy v-else class="h-3.5 w-3.5" />
              <span>{{ copiedAccount ? "Copied" : "Copy" }}</span>
            </button>
          </div>
          <div class="mt-3 grid grid-cols-2 gap-2 border-t border-[#E6EEF5] pt-3 text-xs">
            <div>
              <p class="text-[10px] text-[#7C7C7C]">Account Name</p>
              <p class="font-medium text-[#111827]">{{ salaryAccount.accountName }}</p>
            </div>
            <div>
              <p class="text-[10px] text-[#7C7C7C]">Bank Name</p>
              <p class="font-medium text-[#111827]">{{ salaryAccount.bankName }}</p>
            </div>
          </div>
        </div>
        <div class="mt-4 flex justify-end">
          <button
            type="button"
            class="rounded-xl bg-[#33A7F5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2986C4] cursor-pointer"
            @click="showAccountModal = false"
          >
            Done
          </button>
        </div>
      </div>
    </div>

    <!-- Top-Right Transaction Receipt Modal -->
    <div
      v-if="selectedActivityTx"
      class="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-[6px]"
      @click.self="selectedActivityTx = null"
    >
      <div class="mx-auto flex max-w-[1280px] justify-end px-4 py-6 sm:px-6 lg:px-8">
        <div
          class="flex max-h-[90dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-[20px] bg-white shadow-[0_24px_56px_rgba(16,24,40,0.18)]"
        >
          <div class="flex shrink-0 items-center justify-between border-b border-[#F0F2F5] px-6 py-4 sm:py-5">
            <h3 class="text-[18px] font-medium text-[#101828]">Transaction Details</h3>
            <button
              type="button"
              class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F5F6F8] cursor-pointer"
              @click="selectedActivityTx = null"
            >
              <X class="h-5 w-5" />
            </button>
          </div>
          <div class="bg-[#F7FAFC] p-5">
            <div class="overflow-hidden rounded-[16px] border border-[#F0F2F5] bg-white">
              <div class="border-b border-[#F0F2F5] px-6 py-7 text-center">
                <p class="text-[13px] text-[#667085]">Total Disbursed Amount</p>
                <p class="mt-2 text-[34px] font-bold text-[#101828] tabular-nums">
                  {{ formatNgn(selectedActivityTx.amountMinor) }}
                </p>
                <span
                  class="mt-3 inline-flex rounded-[6px] bg-[#ECFDF3] px-3 py-1 text-[12px] font-medium text-[#16A34A]"
                >
                  {{ selectedActivityTx.status === "SUCCESS" ? "Success" : selectedActivityTx.status }}
                </span>
              </div>
              <div class="space-y-3.5 px-6 py-5 text-[14px]">
                <div class="flex justify-between gap-4">
                  <span class="text-[#667085]">Recipient / Destination</span>
                  <span class="font-semibold text-[#101828]">
                    {{ selectedActivityTx.destinationLabel || selectedActivityTx.description }}
                  </span>
                </div>
                <div class="flex justify-between gap-4">
                  <span class="text-[#667085]">Date</span>
                  <span class="font-semibold text-[#101828]">
                    {{ formatDateShort(selectedActivityTx.createdAt) }}
                  </span>
                </div>
                <div class="flex justify-between gap-4">
                  <span class="text-[#667085]">Settlement Reference</span>
                  <span class="font-mono text-[13px] font-semibold text-[#101828]">
                    Ref: {{ selectedActivityTx.reference }}
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div class="flex justify-end bg-white px-6 py-4">
            <button
              type="button"
              class="inline-flex items-center gap-2 rounded-[10px] px-3 py-2 text-[14px] font-semibold text-[#101828] hover:bg-[#F5F6F8] cursor-pointer"
              @click="activityApi.downloadReceiptPdf(selectedActivityTx.id)"
            >
              <Download class="h-4 w-4" />
              <span>Export</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </AppShell>
</template>
