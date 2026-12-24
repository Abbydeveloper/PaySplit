<script setup lang="ts">
import type { BeneficiaryCategory, WalletCategory } from "@paysplit/shared";
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import {
  Briefcase,
  Check,
  ChevronDown,
  GitBranch,
  Loader2,
  UserCheck,
  Wallet,
  X,
} from "lucide-vue-next";
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { accountsApi } from "@/lib/accounts.api";
import { ApiError } from "@/lib/api";
import { authApi } from "@/lib/auth.api";
import { splitsApi } from "@/lib/splits.api";
import { useAuthStore } from "@/stores/auth.store";

const props = defineProps<{
  open: boolean;
  hasWallets: boolean;
  hasRules: boolean;
}>();

const emit = defineEmits<{
  (e: "close"): void;
  (e: "completed"): void;
}>();

const auth = useAuthStore();
const router = useRouter();
const queryClient = useQueryClient();

const mode = ref<"overview" | "checklist">("overview");
const step = ref<1 | 2 | 3 | 4>(1);
const busy = ref(false);
const errorMsg = ref<string | null>(null);

// Step 1: Income
const employer = ref("");
const monthlySalary = ref("");
const expectedPayday = ref<number>(28);

// Step 2: First Wallet
const walletName = ref("");
const walletCategory = ref<WalletCategory>("EMERGENCY");
const walletTarget = ref("");
const noTargetAmount = ref(false);
const walletAccent = ref<"green" | "blue" | "orange" | "purple">("green");
const createdWalletId = ref<string | null>(null);

// Step 3: First Recipient / Beneficiary
const bankCode = ref("");
const bankSearch = ref("");
const bankDropdownOpen = ref(false);
const bankListRef = ref<HTMLDivElement | null>(null);

const filteredBanks = computed(() => {
  const q = bankSearch.value.trim().toLowerCase();
  const list = banks.value;
  if (!q) return list;
  const rank = (name: string) => {
    const n = name.toLowerCase();
    if (n.startsWith(q)) return 0;
    if (n.split(/\s+/).some((w) => w.startsWith(q))) return 1;
    return 2;
  };
  return list
    .filter((b) => b.name.toLowerCase().includes(q))
    .sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
});

function onBankSearchInput() {
  bankCode.value = "";
  resolvedAccountName.value = "";
  bankDropdownOpen.value = true;
  if (bankListRef.value) {
    bankListRef.value.scrollTop = 0;
  }
}

function selectBank(bank: { code: string; name: string }) {
  bankCode.value = bank.code;
  bankSearch.value = bank.name;
  bankDropdownOpen.value = false;
}

function closeBankDropdownSoon() {
  window.setTimeout(() => {
    bankDropdownOpen.value = false;
  }, 150);
}
const accountNumber = ref("");
const resolvedAccountName = ref("");
const resolvingAccount = ref(false);
const beneficiaryCategory = ref<BeneficiaryCategory>("FAMILY");
const narration = ref("");
const createdBeneficiaryId = ref<string | null>(null);

// Step 4: First Split Rule
const ruleName = ref("");
const rulePriority = ref(1);
const ruleDestinationType = ref<"WALLET" | "BENEFICIARY">("WALLET");
const ruleDestinationId = ref("");
const ruleMethod = ref<"FIXED" | "PERCENTAGE">("FIXED");
const ruleValue = ref("");

const banksQuery = useQuery({
  queryKey: ["banks"],
  queryFn: () => accountsApi.listBanks(),
  enabled: computed(() => props.open && mode.value === "checklist" && step.value >= 3),
});

const walletsQuery = useQuery({
  queryKey: ["wallets"],
  queryFn: () => accountsApi.listWallets(),
  enabled: computed(() => props.open),
});

const beneficiariesQuery = useQuery({
  queryKey: ["beneficiaries"],
  queryFn: () => accountsApi.listBeneficiaries(),
  enabled: computed(() => props.open && mode.value === "checklist"),
});

const banks = computed(() => banksQuery.data.value?.banks ?? []);
const allWallets = computed(() => walletsQuery.data.value?.wallets ?? []);
const allBeneficiaries = computed(() => beneficiariesQuery.data.value?.beneficiaries ?? []);

const isKycDone = computed(() => auth.isKycApproved);
const isChecklistDone = computed(() => props.hasWallets && props.hasRules);

const completionPercent = computed(() => {
  if (isKycDone.value && isChecklistDone.value) return 100;
  if (isKycDone.value) return 67;
  return 34;
});

const donutCircumference = 2 * Math.PI * 38;
const donutOffset = computed(
  () => donutCircumference * (1 - completionPercent.value / 100)
);

const WALLET_CATEGORIES: Array<{ value: WalletCategory; label: string }> = [
  { value: "EMERGENCY", label: "Emergency" },
  { value: "RENT", label: "Rent & Housing" },
  { value: "SAVINGS", label: "Savings" },
  { value: "INVESTMENT", label: "Investment" },
  { value: "BILLS", label: "Bills & Taxes" },
  { value: "TRAVEL", label: "Travel" },
  { value: "EDUCATION", label: "Education" },
  { value: "OTHER", label: "Other" },
];

const BENEFICIARY_CATEGORIES: Array<{ value: BeneficiaryCategory; label: string }> = [
  { value: "FAMILY", label: "Family" },
  { value: "RENT", label: "Rent" },
  { value: "UTILITIES", label: "Utilities" },
  { value: "BILLS", label: "Bills" },
  { value: "EDUCATION", label: "Education" },
  { value: "PERSONAL", label: "Personal" },
  { value: "OTHER", label: "Other" },
];

const ACCENT_OPTIONS = [
  { value: "green" as const, label: "Green", dot: "bg-[#16A34A]" },
  { value: "blue" as const, label: "Blue", dot: "bg-[#33A7F5]" },
  { value: "orange" as const, label: "Orange", dot: "bg-[#FF5722]" },
  { value: "purple" as const, label: "Purple", dot: "bg-[#8B3DFF]" },
];

const STEPS = [
  { num: 1 as const, title: "Income", sub: "Salary Info", icon: Briefcase },
  { num: 2 as const, title: "Wallets", sub: "Savings Vault", icon: Wallet },
  { num: 3 as const, title: "Recipients", sub: "Beneficiary", icon: UserCheck },
  { num: 4 as const, title: "Rules", sub: "Split Strategy", icon: GitBranch },
];

function ordinal(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      mode.value = "overview";
      step.value = 1;
      errorMsg.value = null;
      const prefs = auth.user?.notificationPrefs ?? {};
      employer.value = typeof prefs.employer === "string" ? prefs.employer : "";
      monthlySalary.value =
        typeof prefs.monthlySalaryAmount === "number" && prefs.monthlySalaryAmount > 0
          ? String(prefs.monthlySalaryAmount)
          : "";
      expectedPayday.value = auth.user?.expectedSalaryDay ?? 28;
    }
  }
);

watch([bankCode, accountNumber], async ([code, num]) => {
  const digits = num.replace(/\D/g, "");
  resolvedAccountName.value = "";
  if (!code || digits.length !== 10) return;
  resolvingAccount.value = true;
  errorMsg.value = null;
  try {
    const res = await accountsApi.resolveBankAccount({ bankCode: code, accountNumber: digits });
    resolvedAccountName.value = res.account.accountName;
  } catch (err) {
    errorMsg.value =
      err instanceof ApiError ? err.message : "Could not verify bank account details.";
  } finally {
    resolvingAccount.value = false;
  }
});

function startKyc() {
  emit("close");
  void router.push("/onboarding/kyc");
}

function startChecklist() {
  errorMsg.value = null;
  step.value = 1;
  mode.value = "checklist";
}

function closeModal() {
  if (busy.value) return;
  emit("close");
}

async function submitStep1() {
  errorMsg.value = null;
  const parsedSalary = Number(monthlySalary.value.replace(/[^0-9.]/g, ""));
  busy.value = true;
  try {
    const res = await authApi.updateProfile({
      expectedSalaryDay: expectedPayday.value,
      notificationPrefs: {
        employer: employer.value.trim(),
        monthlySalaryAmount: Number.isFinite(parsedSalary) && parsedSalary > 0 ? parsedSalary : 0,
      },
    });
    auth.setUser(res.user);
    step.value = 2;
  } catch (err) {
    errorMsg.value = err instanceof ApiError ? err.message : "Could not save income details.";
  } finally {
    busy.value = false;
  }
}

async function submitStep2() {
  errorMsg.value = null;
  if (!walletName.value.trim()) {
    if (allWallets.value.length > 0) {
      createdWalletId.value = allWallets.value[0]!.id;
      step.value = 3;
      return;
    }
    errorMsg.value = "Enter a wallet name to create your first savings vault.";
    return;
  }

  const parsedTarget = Number(walletTarget.value.replace(/[^0-9.]/g, ""));
  busy.value = true;
  try {
    const res = await accountsApi.createWallet({
      name: walletName.value.trim(),
      category: walletCategory.value,
      targetAmountMinor:
        !noTargetAmount.value && Number.isFinite(parsedTarget) && parsedTarget > 0
          ? Math.round(parsedTarget * 100)
          : null,
    });
    createdWalletId.value = res.wallet.id;
    await queryClient.invalidateQueries({ queryKey: ["wallets"] });
    step.value = 3;
  } catch (err) {
    errorMsg.value = err instanceof ApiError ? err.message : "Could not create wallet.";
  } finally {
    busy.value = false;
  }
}

async function submitStep3(skip = false) {
  errorMsg.value = null;
  if (skip || (!bankCode.value && !accountNumber.value.trim())) {
    prepareStep4Defaults();
    step.value = 4;
    return;
  }

  const digits = accountNumber.value.replace(/\D/g, "");
  if (!bankCode.value || digits.length !== 10 || !resolvedAccountName.value) {
    errorMsg.value = "Select a bank and enter a valid 10-digit account number first, or skip.";
    return;
  }

  const selectedBank = banks.value.find((b) => b.code === bankCode.value);
  busy.value = true;
  try {
    const res = await accountsApi.createBeneficiary({
      name: resolvedAccountName.value,
      category: beneficiaryCategory.value,
      bankName: selectedBank?.name ?? "Bank",
      bankCode: bankCode.value,
      accountNumber: digits,
      accountName: resolvedAccountName.value,
      narration: narration.value.trim() || undefined,
    });
    createdBeneficiaryId.value = res.beneficiary.id;
    await queryClient.invalidateQueries({ queryKey: ["beneficiaries"] });
    prepareStep4Defaults();
    step.value = 4;
  } catch (err) {
    errorMsg.value = err instanceof ApiError ? err.message : "Could not save beneficiary.";
  } finally {
    busy.value = false;
  }
}

function prepareStep4Defaults() {
  if (createdWalletId.value || allWallets.value.length > 0) {
    ruleDestinationType.value = "WALLET";
    ruleDestinationId.value = createdWalletId.value ?? allWallets.value[0]?.id ?? "";
  } else if (createdBeneficiaryId.value || allBeneficiaries.value.length > 0) {
    ruleDestinationType.value = "BENEFICIARY";
    ruleDestinationId.value = createdBeneficiaryId.value ?? allBeneficiaries.value[0]?.id ?? "";
  }
}

async function submitStep4() {
  errorMsg.value = null;
  const numVal = Number(ruleValue.value.replace(/[^0-9.]/g, ""));
  if (!ruleName.value.trim()) {
    errorMsg.value = "Enter a rule name.";
    return;
  }
  if (!ruleDestinationId.value) {
    errorMsg.value = "Select a destination wallet or beneficiary.";
    return;
  }
  if (!Number.isFinite(numVal) || numVal <= 0) {
    errorMsg.value = "Enter a valid allocation amount or percentage.";
    return;
  }

  const allocationValue =
    ruleMethod.value === "FIXED" ? Math.round(numVal * 100) : Math.round(numVal * 100);

  busy.value = true;
  try {
    await splitsApi.createRule({
      name: ruleName.value.trim(),
      destinationType: ruleDestinationType.value,
      walletId: ruleDestinationType.value === "WALLET" ? ruleDestinationId.value : undefined,
      beneficiaryId:
        ruleDestinationType.value === "BENEFICIARY" ? ruleDestinationId.value : undefined,
      allocationMethod: ruleMethod.value,
      allocationValue,
      priority: rulePriority.value,
    });
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["split-rules"] }),
      queryClient.invalidateQueries({ queryKey: ["wallets"] }),
      queryClient.invalidateQueries({ queryKey: ["beneficiaries"] }),
    ]);
    emit("completed");
    emit("close");
  } catch (err) {
    errorMsg.value = err instanceof ApiError ? err.message : "Could not create split rule.";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <!-- MODE 1: Top-Right Anchored Complete Onboarding Modal (exact Figma 420 × 581) -->
  <div
    v-if="open && mode === 'overview'"
    class="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-[6px]"
    @click.self="closeModal"
  >
    <div class="mx-auto flex max-w-[1280px] justify-end px-4 py-6 sm:px-6 lg:px-8">
      <div
        class="flex max-h-[90dvh] w-full max-w-[420px] flex-col overflow-hidden rounded-[24px] bg-white shadow-[0_24px_56px_rgba(16,24,40,0.18)]"
      >
        <!-- Header -->
        <div class="flex shrink-0 items-center justify-between border-b border-[#EAECF0] px-6 py-4 sm:py-5">
          <h2 class="text-[18px] leading-[24px] font-medium text-[#101828]">
            Complete Onboarding
          </h2>
          <button
            type="button"
            aria-label="Close onboarding modal"
            class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F5F6F8] hover:text-[#101828] transition-colors cursor-pointer"
            @click="closeModal"
          >
            <X class="h-5 w-5" />
          </button>
        </div>

        <!-- Body -->
        <div class="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <!-- Progress Summary Row with Donut -->
          <div class="flex items-center justify-between gap-4 border-b border-[#EAECF0] pb-5">
            <div class="min-w-0">
              <h3 class="text-[22px] leading-[28px] font-semibold tracking-[-0.015em] text-[#101828]">
                Complete your<br />account setup
              </h3>
              <p class="mt-2 text-[12.5px] leading-[18px] text-[#667085]">
                Verify your account to upgrade to a Tier 2. Unlock splitting and get a dedicated
                account number
              </p>
            </div>

            <!-- Circular Donut Progress Ring -->
            <div class="relative flex h-[96px] w-[96px] shrink-0 items-center justify-center">
              <svg class="h-[96px] w-[96px] -rotate-90" viewBox="0 0 96 96">
                <circle
                  cx="48"
                  cy="48"
                  r="38"
                  fill="none"
                  stroke="#EAF5FF"
                  stroke-width="14"
                />
                <circle
                  cx="48"
                  cy="48"
                  r="38"
                  fill="none"
                  stroke="#33A7F5"
                  stroke-width="14"
                  stroke-linecap="butt"
                  :stroke-dasharray="donutCircumference"
                  :stroke-dashoffset="donutOffset"
                  class="transition-all duration-500"
                />
              </svg>
              <span class="absolute text-[16px] font-semibold text-[#101828] tabular-nums">
                {{ completionPercent }}%
              </span>
            </div>
          </div>

          <!-- 3 Checklist Cards -->
          <div class="space-y-3.5">
            <!-- Step 1: Signup Account -->
            <div
              class="flex items-center justify-between gap-3 rounded-[18px] border border-[#EAECF0] bg-white px-4 py-4"
            >
              <div class="min-w-0">
                <p class="text-[16px] leading-[22px] font-semibold text-[#101828]">
                  Signup Account
                </p>
                <p class="mt-0.5 text-[13px] leading-[18px] text-[#667085]">
                  Create your Paysplit account
                </p>
              </div>
              <span
                class="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#F2F4F7] px-3 py-1.5 text-[12px] font-medium text-[#667085]"
              >
                <span class="flex h-4 w-4 items-center justify-center rounded-full bg-[#16A34A] text-white">
                  <Check class="h-2.5 w-2.5" :stroke-width="3" />
                </span>
                Done
              </span>
            </div>

            <!-- Step 2: Complete KYC -->
            <div
              class="flex items-center justify-between gap-3 rounded-[18px] border border-[#EAECF0] bg-white px-4 py-4"
            >
              <div class="min-w-0">
                <p class="text-[16px] leading-[22px] font-semibold text-[#101828]">
                  Complete KYC
                </p>
                <p class="mt-0.5 text-[13px] leading-[18px] text-[#667085]">
                  Verify using a government-issued ID
                </p>
              </div>
              <span
                v-if="isKycDone"
                class="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#F2F4F7] px-3 py-1.5 text-[12px] font-medium text-[#667085]"
              >
                <span class="flex h-4 w-4 items-center justify-center rounded-full bg-[#16A34A] text-white">
                  <Check class="h-2.5 w-2.5" :stroke-width="3" />
                </span>
                Done
              </span>
              <button
                v-else
                type="button"
                class="inline-flex h-[34px] shrink-0 items-center justify-center rounded-[10px] bg-[#33A7F5] px-4 text-[13px] font-medium text-white hover:bg-[#2986C4] transition-colors cursor-pointer"
                @click="startKyc"
              >
                Start
              </button>
            </div>

            <!-- Step 3: Setup Checklist -->
            <div
              class="flex items-center justify-between gap-3 rounded-[18px] border border-[#EAECF0] bg-white px-4 py-4"
            >
              <div class="min-w-0">
                <p class="text-[16px] leading-[22px] font-semibold text-[#101828]">
                  Setup Checklist
                </p>
                <p class="mt-0.5 text-[13px] leading-[18px] text-[#667085]">
                  Add salary source and set your first rule.
                </p>
              </div>
              <span
                v-if="isChecklistDone"
                class="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#F2F4F7] px-3 py-1.5 text-[12px] font-medium text-[#667085]"
              >
                <span class="flex h-4 w-4 items-center justify-center rounded-full bg-[#16A34A] text-white">
                  <Check class="h-2.5 w-2.5" :stroke-width="3" />
                </span>
                Done
              </span>
              <button
                v-else
                type="button"
                class="inline-flex h-[34px] shrink-0 items-center justify-center rounded-[10px] bg-[#33A7F5] px-4 text-[13px] font-medium text-white hover:bg-[#2986C4] transition-colors cursor-pointer"
                @click="startChecklist"
              >
                Start
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- MODE 2: Centered 4-Step Configure your Salary Partitions Wizard (exact Figma) -->
  <div
    v-else-if="open && mode === 'checklist'"
    class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/45 p-4 backdrop-blur-[6px]"
    @click.self="closeModal"
  >
    <div
      class="relative flex max-h-[90dvh] w-full max-w-[580px] flex-col overflow-hidden rounded-[24px] bg-white shadow-[0_24px_56px_rgba(16,24,40,0.2)]"
    >
      <!-- Subtle top ambient glow + Close button -->
      <div class="relative shrink-0 bg-gradient-to-b from-[#F4F9FE] to-white px-5 pt-6 pb-4 text-center sm:px-7 sm:pt-7 sm:pb-5">
        <button
          type="button"
          aria-label="Close setup wizard"
          :disabled="busy"
          class="absolute right-5 top-5 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#667085] hover:bg-white hover:text-[#101828] cursor-pointer"
          @click="closeModal"
        >
          <X class="h-4 w-4" />
        </button>

        <h2 class="text-[20px] leading-[26px] font-semibold text-[#101828]">
          Configure your Salary Partitions
        </h2>
        <p class="mt-1 text-[12.5px] text-[#667085]">
          Complete 4 steps to activate automated payroll distribution.
        </p>

        <!-- 4-Step Progress Bar -->
        <div class="relative mt-6 grid grid-cols-4 items-start gap-2">
          <!-- Connector line behind icons -->
          <div class="pointer-events-none absolute left-[12.5%] right-[12.5%] top-[19px] h-[2px] bg-[#EAECF0]">
            <div
              class="h-full bg-[#33A7F5] transition-all duration-300"
              :style="{ width: `${((step - 1) / 3) * 100}%` }"
            />
          </div>

          <div v-for="s in STEPS" :key="s.num" class="relative z-10 flex flex-col items-center">
            <div
              :class="[
                'flex h-[38px] w-[38px] items-center justify-center rounded-[12px] border transition-colors',
                step >= s.num
                  ? 'border-[#BCE3FC] bg-[#DFF2FF] text-[#33A7F5]'
                  : 'border-[#EAECF0] bg-white text-[#98A2B3]',
              ]"
            >
              <component :is="s.icon" class="h-[18px] w-[18px]" :stroke-width="2" />
            </div>
            <p
              :class="[
                'mt-2 text-[12px] font-semibold',
                step >= s.num ? 'text-[#101828]' : 'text-[#98A2B3]',
              ]"
            >
              {{ s.title }}
            </p>
            <p class="text-[10.5px] text-[#98A2B3]">{{ s.sub }}</p>
          </div>
        </div>
      </div>

      <!-- Wizard Form Body -->
      <div class="flex-1 overflow-y-auto px-5 pb-6 pt-2 sm:px-7 sm:pb-7">
        <div
          v-if="errorMsg"
          class="mb-4 rounded-[12px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12.5px] text-red-700"
        >
          {{ errorMsg }}
        </div>

        <!-- STEP 1: Income / Salary Info -->
        <form v-if="step === 1" class="space-y-4" @submit.prevent="submitStep1">
          <h3 class="text-[15px] font-semibold text-[#101828]">Salary Income Source</h3>
          <div class="space-y-3.5 rounded-[16px] border border-[#F0F2F5] bg-[#FAFAFB] p-4">
            <div>
              <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">Employer</label>
              <input
                v-model="employer"
                type="text"
                placeholder="e.g. Talent Nation"
                class="h-[44px] w-full rounded-[12px] border border-[#E4E7EC] bg-white px-3.5 text-[13.5px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
              />
            </div>

            <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">
                  Monthly Salary Amount (₦)
                </label>
                <input
                  v-model="monthlySalary"
                  type="text"
                  inputmode="numeric"
                  placeholder="e.g. 850,000"
                  class="h-[44px] w-full rounded-[12px] border border-[#E4E7EC] bg-white px-3.5 text-[13.5px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
                />
              </div>
              <div>
                <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">
                  Expected Payday
                </label>
                <div class="relative">
                  <select
                    v-model.number="expectedPayday"
                    class="h-[44px] w-full appearance-none rounded-[12px] border border-[#E4E7EC] bg-white pl-3.5 pr-9 text-[13.5px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
                  >
                    <option v-for="d in 31" :key="d" :value="d">{{ ordinal(d) }}</option>
                  </select>
                  <ChevronDown
                    class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]"
                  />
                </div>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              class="inline-flex h-[48px] items-center justify-center rounded-[12px] border border-[#E4E7EC] bg-white text-[14px] font-medium text-[#344054] hover:bg-[#F9FAFB] cursor-pointer"
              @click="mode = 'overview'"
            >
              Go Back
            </button>
            <button
              type="submit"
              :disabled="busy"
              class="inline-flex h-[48px] items-center justify-center gap-2 rounded-[12px] bg-[#33A7F5] text-[14px] font-medium text-white hover:bg-[#2986C4] disabled:opacity-60 cursor-pointer"
            >
              <Loader2 v-if="busy" class="h-4 w-4 animate-spin" />
              <span>Next</span>
            </button>
          </div>
        </form>

        <!-- STEP 2: Create First Wallet (exact Figma) -->
        <form v-else-if="step === 2" class="space-y-4" @submit.prevent="submitStep2">
          <h3 class="text-[15px] font-semibold text-[#101828]">Create First Wallet</h3>

          <div class="space-y-3.5 rounded-[16px] border border-[#F0F2F5] bg-[#FAFAFB] p-4">
            <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">
                  Wallet Name *
                </label>
                <input
                  v-model="walletName"
                  type="text"
                  placeholder="e.g Children school fees"
                  class="h-[44px] w-full rounded-[12px] border border-[#E4E7EC] bg-white px-3.5 text-[13.5px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
                />
              </div>

              <div>
                <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">
                  Select Category
                </label>
                <div class="relative">
                  <select
                    v-model="walletCategory"
                    class="h-[44px] w-full appearance-none rounded-[12px] border border-[#E4E7EC] bg-white pl-3.5 pr-9 text-[13.5px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
                  >
                    <option v-for="c in WALLET_CATEGORIES" :key="c.value" :value="c.value">
                      {{ c.label }}
                    </option>
                  </select>
                  <ChevronDown
                    class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]"
                  />
                </div>
              </div>

              <div>
                <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">
                  Budget Target Amount (₦)
                </label>
                <input
                  v-model="walletTarget"
                  type="text"
                  inputmode="numeric"
                  :disabled="noTargetAmount"
                  placeholder="e.g ₦1,500,000"
                  class="h-[44px] w-full rounded-[12px] border border-[#E4E7EC] bg-white px-3.5 text-[13.5px] text-[#101828] disabled:bg-[#F2F4F7] focus:border-[#33A7F5] focus:outline-none"
                />
                <label class="mt-2 inline-flex items-center gap-2 text-[12px] text-[#667085] cursor-pointer">
                  <input v-model="noTargetAmount" type="checkbox" class="rounded border-[#D0D5DD]" />
                  No Targeted Amount
                </label>
              </div>

              <div>
                <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">
                  Accent Color
                </label>
                <div class="relative flex h-[44px] items-center rounded-[12px] border border-[#E4E7EC] bg-white px-3">
                  <span
                    :class="[
                      'mr-2 h-4 w-4 shrink-0 rounded-full',
                      ACCENT_OPTIONS.find((a) => a.value === walletAccent)?.dot,
                    ]"
                  />
                  <select
                    v-model="walletAccent"
                    class="h-full w-full appearance-none bg-transparent pr-6 text-[13.5px] text-[#101828] focus:outline-none"
                  >
                    <option v-for="a in ACCENT_OPTIONS" :key="a.value" :value="a.value">
                      {{ a.label }}
                    </option>
                  </select>
                  <ChevronDown
                    class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]"
                  />
                </div>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              class="inline-flex h-[48px] items-center justify-center rounded-[12px] border border-[#E4E7EC] bg-white text-[14px] font-medium text-[#344054] hover:bg-[#F9FAFB] cursor-pointer"
              @click="step = 1"
            >
              Go Back
            </button>
            <button
              type="submit"
              :disabled="busy"
              class="inline-flex h-[48px] items-center justify-center gap-2 rounded-[12px] bg-[#33A7F5] text-[14px] font-medium text-white hover:bg-[#2986C4] disabled:opacity-60 cursor-pointer"
            >
              <Loader2 v-if="busy" class="h-4 w-4 animate-spin" />
              <span>Next</span>
            </button>
          </div>
        </form>

        <!-- STEP 3: Create First Recipient/Beneficiary (exact Figma) -->
        <form v-else-if="step === 3" class="space-y-4" @submit.prevent="submitStep3(false)">
          <div class="flex items-center justify-between">
            <h3 class="text-[15px] font-semibold text-[#101828]">
              Create First Recipient/Beneficiary
            </h3>
            <button
              type="button"
              class="text-[12.5px] font-medium text-[#33A7F5] hover:underline cursor-pointer"
              @click="submitStep3(true)"
            >
              Skip for now
            </button>
          </div>

          <div class="space-y-3.5 rounded-[16px] border border-[#F0F2F5] bg-[#FAFAFB] p-4">
            <div>
              <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">
                Bank Name *
              </label>
              <div class="relative">
                <input
                  v-model="bankSearch"
                  type="text"
                  autocomplete="off"
                  placeholder="Type to search bank (e.g. Access Bank)"
                  class="h-[44px] w-full rounded-[12px] border border-[#E4E7EC] bg-white pl-3.5 pr-9 text-[13.5px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
                  @focus="bankDropdownOpen = true"
                  @input="onBankSearchInput"
                  @blur="closeBankDropdownSoon"
                  @keydown.esc="bankDropdownOpen = false"
                />
                <ChevronDown
                  class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]"
                />
                <div
                  v-if="bankDropdownOpen"
                  ref="bankListRef"
                  class="absolute left-0 right-0 top-[calc(100%+4px)] z-30 max-h-52 overflow-y-auto rounded-[12px] border border-[#E4E7EC] bg-white py-1 shadow-[0_12px_28px_rgba(16,24,40,0.12)]"
                >
                  <button
                    v-for="b in filteredBanks"
                    :key="b.code"
                    type="button"
                    class="flex w-full items-center justify-between px-3.5 py-2 text-left text-[13.5px] transition-colors cursor-pointer"
                    :class="
                      bankCode === b.code
                        ? 'bg-[#EEF8FF] font-medium text-[#0284C7]'
                        : 'text-[#101828] hover:bg-[#F9FAFB]'
                    "
                    @mousedown.prevent="selectBank(b)"
                  >
                    <span>{{ b.name }}</span>
                  </button>
                  <p
                    v-if="filteredBanks.length === 0"
                    class="px-3.5 py-2.5 text-[12.5px] text-[#667085]"
                  >
                    No matching banks found.
                  </p>
                </div>
              </div>
            </div>

            <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">
                  Account Number (10 Digits)
                </label>
                <input
                  v-model="accountNumber"
                  type="text"
                  maxlength="10"
                  inputmode="numeric"
                  placeholder="e.g 1234567898"
                  class="h-[44px] w-full rounded-[12px] border border-[#E4E7EC] bg-white px-3.5 text-[13.5px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
                />
                <p v-if="resolvingAccount" class="mt-1.5 text-[12px] text-[#667085]">
                  Verifying account name...
                </p>
                <p
                  v-else-if="resolvedAccountName"
                  class="mt-1.5 inline-flex items-center gap-1.5 text-[12px] font-medium text-[#16A34A]"
                >
                  <span>{{ resolvedAccountName }}</span>
                  <span class="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#16A34A] text-white">
                    <Check class="h-2.5 w-2.5" :stroke-width="3" />
                  </span>
                </p>
              </div>

              <div>
                <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">
                  Select Category
                </label>
                <div class="relative">
                  <select
                    v-model="beneficiaryCategory"
                    class="h-[44px] w-full appearance-none rounded-[12px] border border-[#E4E7EC] bg-white pl-3.5 pr-9 text-[13.5px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
                  >
                    <option v-for="c in BENEFICIARY_CATEGORIES" :key="c.value" :value="c.value">
                      {{ c.label }}
                    </option>
                  </select>
                  <ChevronDown
                    class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]"
                  />
                </div>
              </div>
            </div>

            <div>
              <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">
                Payment Narration / Reference Note (optional)
              </label>
              <input
                v-model="narration"
                type="text"
                placeholder="e.g., payment for rent"
                class="h-[44px] w-full rounded-[12px] border border-[#E4E7EC] bg-white px-3.5 text-[13.5px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
              />
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              class="inline-flex h-[48px] items-center justify-center rounded-[12px] border border-[#E4E7EC] bg-white text-[14px] font-medium text-[#344054] hover:bg-[#F9FAFB] cursor-pointer"
              @click="step = 2"
            >
              Go Back
            </button>
            <button
              type="submit"
              :disabled="busy"
              class="inline-flex h-[48px] items-center justify-center gap-2 rounded-[12px] bg-[#33A7F5] text-[14px] font-medium text-white hover:bg-[#2986C4] disabled:opacity-60 cursor-pointer"
            >
              <Loader2 v-if="busy" class="h-4 w-4 animate-spin" />
              <span>Create Split Rule</span>
            </button>
          </div>
        </form>

        <!-- STEP 4: Create First Split Rule -->
        <form v-else class="space-y-4" @submit.prevent="submitStep4">
          <h3 class="text-[15px] font-semibold text-[#101828]">Create First Split Rule</h3>

          <div class="space-y-3.5 rounded-[16px] border border-[#F0F2F5] bg-[#FAFAFB] p-4">
            <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-[1fr_110px]">
              <div>
                <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">
                  Rule Name *
                </label>
                <input
                  v-model="ruleName"
                  type="text"
                  placeholder="e.g. Monthly Emergency Savings"
                  class="h-[44px] w-full rounded-[12px] border border-[#E4E7EC] bg-white px-3.5 text-[13.5px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
                />
              </div>
              <div>
                <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">
                  Priority
                </label>
                <input
                  v-model.number="rulePriority"
                  type="number"
                  min="1"
                  max="99"
                  class="h-[44px] w-full rounded-[12px] border border-[#E4E7EC] bg-white px-3 text-[13.5px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
                />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <button
                type="button"
                :class="[
                  'rounded-[12px] border px-3.5 py-2.5 text-left transition-colors cursor-pointer',
                  ruleDestinationType === 'WALLET'
                    ? 'border-[#33A7F5] bg-[#EAF6FF]/60'
                    : 'border-[#E4E7EC] bg-white',
                ]"
                @click="
                  ruleDestinationType = 'WALLET';
                  ruleDestinationId = createdWalletId ?? allWallets[0]?.id ?? '';
                "
              >
                <p class="text-[13px] font-semibold text-[#101828]">Move to Wallet</p>
                <p class="text-[11px] text-[#667085]">Internal savings vault</p>
              </button>
              <button
                type="button"
                :class="[
                  'rounded-[12px] border px-3.5 py-2.5 text-left transition-colors cursor-pointer',
                  ruleDestinationType === 'BENEFICIARY'
                    ? 'border-[#33A7F5] bg-[#EAF6FF]/60'
                    : 'border-[#E4E7EC] bg-white',
                ]"
                @click="
                  ruleDestinationType = 'BENEFICIARY';
                  ruleDestinationId = createdBeneficiaryId ?? allBeneficiaries[0]?.id ?? '';
                "
              >
                <p class="text-[13px] font-semibold text-[#101828]">Send to Beneficiary</p>
                <p class="text-[11px] text-[#667085]">External bank payout</p>
              </button>
            </div>

            <div>
              <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">
                {{ ruleDestinationType === "WALLET" ? "Select Wallet *" : "Select Beneficiary *" }}
              </label>
              <div class="relative">
                <select
                  v-model="ruleDestinationId"
                  class="h-[44px] w-full appearance-none rounded-[12px] border border-[#E4E7EC] bg-white pl-3.5 pr-9 text-[13.5px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
                >
                  <option value="">Choose destination...</option>
                  <template v-if="ruleDestinationType === 'WALLET'">
                    <option v-for="w in allWallets" :key="w.id" :value="w.id">{{ w.name }}</option>
                  </template>
                  <template v-else>
                    <option v-for="b in allBeneficiaries" :key="b.id" :value="b.id">
                      {{ b.name }} ({{ b.bankName }})
                    </option>
                  </template>
                </select>
                <ChevronDown
                  class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]"
                />
              </div>
            </div>

            <div>
              <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">
                Allocation Method &amp; Value *
              </label>
              <div class="mb-2 inline-flex rounded-[10px] bg-[#F2F4F7] p-1">
                <button
                  type="button"
                  :class="[
                    'rounded-[8px] px-3 py-1 text-[12px] font-medium cursor-pointer',
                    ruleMethod === 'FIXED' ? 'bg-white text-[#101828] shadow-xs' : 'text-[#667085]',
                  ]"
                  @click="ruleMethod = 'FIXED'"
                >
                  Fixed Amount (₦)
                </button>
                <button
                  type="button"
                  :class="[
                    'rounded-[8px] px-3 py-1 text-[12px] font-medium cursor-pointer',
                    ruleMethod === 'PERCENTAGE'
                      ? 'bg-white text-[#101828] shadow-xs'
                      : 'text-[#667085]',
                  ]"
                  @click="ruleMethod = 'PERCENTAGE'"
                >
                  Percentage (%)
                </button>
              </div>
              <input
                v-model="ruleValue"
                type="text"
                inputmode="decimal"
                :placeholder="ruleMethod === 'FIXED' ? 'e.g. 100000' : 'e.g. 20'"
                class="h-[44px] w-full rounded-[12px] border border-[#E4E7EC] bg-white px-3.5 text-[13.5px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
              />
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              class="inline-flex h-[48px] items-center justify-center rounded-[12px] border border-[#E4E7EC] bg-white text-[14px] font-medium text-[#344054] hover:bg-[#F9FAFB] cursor-pointer"
              @click="step = 3"
            >
              Go Back
            </button>
            <button
              type="submit"
              :disabled="busy"
              class="inline-flex h-[48px] items-center justify-center gap-2 rounded-[12px] bg-[#33A7F5] text-[14px] font-medium text-white hover:bg-[#2986C4] disabled:opacity-60 cursor-pointer"
            >
              <Loader2 v-if="busy" class="h-4 w-4 animate-spin" />
              <span>Activate Split Rule</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
