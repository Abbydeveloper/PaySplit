<script setup lang="ts">
import { formatMinorUnits } from "@paysplit/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import {
  ArrowLeftRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Plus,
  Trash2,
  UserPlus,
  Wallet as WalletIcon,
  X,
} from "lucide-vue-next";
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import AppShell from "@/components/AppShell.vue";
import { accountsApi, type WalletDto } from "@/lib/accounts.api";
import { ApiError } from "@/lib/api";
import { useAuthStore } from "@/stores/auth.store";

const auth = useAuthStore();
const queryClient = useQueryClient();

const activeTab = ref<"WALLETS" | "BENEFICIARIES">("WALLETS");
const copied = ref(false);
const errorBanner = ref("");
const successBanner = ref("");

// Modals
const showWalletModal = ref(false);
const showBeneficiaryModal = ref(false);
const moveWalletTarget = ref<WalletDto | null>(null);
const moveAmountNaira = ref("");

// Wallet form
const walletName = ref("");
const walletTargetNaira = ref("");

// Beneficiary form
const selectedBankCode = ref("");
const beneficiaryAccountNumber = ref("");
const beneficiaryNickname = ref("");
const resolvedAccountName = ref("");
const resolvingAccount = ref(false);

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

const banksQuery = useQuery({
  queryKey: ["banks"],
  queryFn: () => accountsApi.listBanks(),
});

const salaryAccount = computed(() => salaryQuery.data.value?.salaryAccount ?? null);
const wallets = computed(() => walletsQuery.data.value?.wallets ?? []);
const beneficiaries = computed(() => beneficiariesQuery.data.value?.beneficiaries ?? []);
const banks = computed(() => banksQuery.data.value?.banks ?? []);

const totalWalletMinor = computed(() =>
  wallets.value.reduce((acc, w) => acc + Number(w.balanceMinor), 0)
);

function formatNgn(minor: string | number) {
  return formatMinorUnits(Number(minor), "NGN");
}

function progressPercent(w: WalletDto): number {
  if (!w.targetAmountMinor || Number(w.targetAmountMinor) <= 0) return 0;
  return Math.min(100, Math.round((Number(w.balanceMinor) / Number(w.targetAmountMinor)) * 100));
}

async function copyAccount() {
  if (!salaryAccount.value) return;
  await navigator.clipboard.writeText(salaryAccount.value.accountNumber);
  copied.value = true;
  setTimeout(() => (copied.value = false), 2000);
}

const provisionMutation = useMutation({
  mutationFn: () => accountsApi.provisionSalaryAccount(),
  onSuccess: () => {
    errorBanner.value = "";
    successBanner.value = "Dedicated salary account provisioned.";
    void queryClient.invalidateQueries({ queryKey: ["salary-account"] });
  },
  onError: (err) => {
    errorBanner.value = err instanceof ApiError ? err.message : "Could not provision account.";
  },
});

const createWalletMutation = useMutation({
  mutationFn: () => {
    const targetMinor =
      walletTargetNaira.value.trim() !== ""
        ? Math.round(Number(walletTargetNaira.value) * 100)
        : undefined;
    return accountsApi.createWallet({
      name: walletName.value.trim(),
      category: "SAVINGS",
      targetAmountMinor: targetMinor && targetMinor > 0 ? targetMinor : undefined,
    });
  },
  onSuccess: () => {
    walletName.value = "";
    walletTargetNaira.value = "";
    showWalletModal.value = false;
    errorBanner.value = "";
    successBanner.value = "Savings wallet created.";
    void queryClient.invalidateQueries({ queryKey: ["wallets"] });
  },
  onError: (err) => {
    errorBanner.value = err instanceof ApiError ? err.message : "Could not create wallet.";
  },
});

const archiveWalletMutation = useMutation({
  mutationFn: (id: string) => accountsApi.archiveWallet(id),
  onSuccess: () => {
    successBanner.value = "Wallet archived.";
    void queryClient.invalidateQueries({ queryKey: ["wallets"] });
  },
  onError: (err) => {
    errorBanner.value = err instanceof ApiError ? err.message : "Could not archive wallet.";
  },
});

const moveMutation = useMutation({
  mutationFn: () => {
    if (!moveWalletTarget.value) throw new Error("No wallet selected");
    return accountsApi.moveWalletToSalary(moveWalletTarget.value.id, {
      amountMinor: Math.round(Number(moveAmountNaira.value) * 100),
    });
  },
  onSuccess: () => {
    moveWalletTarget.value = null;
    moveAmountNaira.value = "";
    errorBanner.value = "";
    successBanner.value = "Funds moved to your dedicated salary account.";
    void queryClient.invalidateQueries({ queryKey: ["wallets"] });
    void queryClient.invalidateQueries({ queryKey: ["salary-account"] });
  },
  onError: (err) => {
    errorBanner.value = err instanceof ApiError ? err.message : "Could not move funds.";
  },
});

async function handleResolveAccount() {
  if (!selectedBankCode.value || beneficiaryAccountNumber.value.trim().length !== 10) return;
  resolvingAccount.value = true;
  resolvedAccountName.value = "";
  errorBanner.value = "";
  try {
    const res = await accountsApi.resolveBankAccount({
      bankCode: selectedBankCode.value,
      accountNumber: beneficiaryAccountNumber.value.trim(),
    });
    resolvedAccountName.value = res.account.accountName;
  } catch (err) {
    errorBanner.value = err instanceof ApiError ? err.message : "Could not resolve account.";
  } finally {
    resolvingAccount.value = false;
  }
}

const createBeneficiaryMutation = useMutation({
  mutationFn: () => {
    const bank = banks.value.find((b) => b.code === selectedBankCode.value);
    const resolvedName = resolvedAccountName.value || beneficiaryNickname.value.trim() || "Beneficiary";
    return accountsApi.createBeneficiary({
      name: beneficiaryNickname.value.trim() || resolvedName,
      category: "FAMILY",
      bankCode: selectedBankCode.value,
      bankName: bank?.name ?? selectedBankCode.value,
      accountNumber: beneficiaryAccountNumber.value.trim(),
      accountName: resolvedName,
      narration: beneficiaryNickname.value.trim() || undefined,
    });
  },
  onSuccess: () => {
    selectedBankCode.value = "";
    beneficiaryAccountNumber.value = "";
    beneficiaryNickname.value = "";
    resolvedAccountName.value = "";
    showBeneficiaryModal.value = false;
    errorBanner.value = "";
    successBanner.value = "Beneficiary added.";
    void queryClient.invalidateQueries({ queryKey: ["beneficiaries"] });
  },
  onError: (err) => {
    errorBanner.value = err instanceof ApiError ? err.message : "Could not add beneficiary.";
  },
});

const archiveBeneficiaryMutation = useMutation({
  mutationFn: (id: string) => accountsApi.archiveBeneficiary(id),
  onSuccess: () => {
    successBanner.value = "Beneficiary removed.";
    void queryClient.invalidateQueries({ queryKey: ["beneficiaries"] });
  },
  onError: (err) => {
    errorBanner.value = err instanceof ApiError ? err.message : "Could not remove beneficiary.";
  },
});

const walletBadges = [
  "bg-emerald-500",
  "bg-[#FF9538]",
  "bg-violet-500",
  "bg-[#33A7F5]",
  "bg-rose-500",
];
</script>

<template>
  <AppShell>
    <div class="space-y-6">
      <!-- Breadcrumb & Header (exact Figma) -->
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-xl font-semibold text-[#111827]">Destinations</h1>
          <p class="mt-0.5 text-xs text-[#7C7C7C]">
            <RouterLink to="/dashboard" class="text-[#33A7F5] hover:underline">Dashboard</RouterLink>
            <span class="mx-1.5">/</span>
            <span>Destinations</span>
          </p>
        </div>

        <div class="flex items-center gap-2.5">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl border border-[#E1E1E1] bg-white px-4 py-2 text-xs font-semibold text-[#414141] hover:bg-[#F5F5F5] transition-colors cursor-pointer"
            @click="showBeneficiaryModal = true"
          >
            <UserPlus class="h-3.5 w-3.5" />
            <span>Add Beneficiary</span>
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl bg-[#33A7F5] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#2986C4] transition-colors cursor-pointer"
            @click="showWalletModal = true"
          >
            <Plus class="h-3.5 w-3.5" />
            <span>Create Wallet</span>
          </button>
        </div>
      </div>

      <!-- Feedback banners -->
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

      <!-- Dedicated Salary Account + Summary KPIs -->
      <section class="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div class="rounded-2xl bg-[#F2F7FB] p-5 lg:col-span-2">
          <div class="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p class="text-xs font-medium text-[#5F5F5F]">Dedicated Salary Collection Account</p>
              <p class="mt-1.5 text-3xl font-bold text-[#111827] tabular-nums">
                {{ formatNgn(salaryAccount?.balanceMinor ?? "0") }}
              </p>
              <div v-if="salaryAccount" class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <span class="font-mono font-semibold text-[#111827]">
                  {{ salaryAccount.accountNumber }}
                </span>
                <span class="text-[#5F5F5F]">{{ salaryAccount.bankName }}</span>
                <span class="text-[#7C7C7C]">{{ salaryAccount.accountName }}</span>
              </div>
              <p v-else class="mt-2 text-xs text-[#7C7C7C]">
                {{
                  auth.isKycApproved
                    ? "Provision your dedicated virtual account to receive salary deposits."
                    : "Complete KYC verification to unlock your dedicated salary account."
                }}
              </p>
            </div>

            <button
              v-if="salaryAccount"
              type="button"
              class="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#33A7F5] shadow-xs hover:bg-[#EBF6FE] cursor-pointer"
              @click="copyAccount"
            >
              <Check v-if="copied" class="h-3.5 w-3.5 text-[#34C759]" />
              <Copy v-else class="h-3.5 w-3.5" />
              <span>{{ copied ? "Copied" : "Copy Account" }}</span>
            </button>
            <button
              v-else-if="auth.isKycApproved"
              type="button"
              :disabled="provisionMutation.isPending.value"
              class="inline-flex items-center gap-1.5 rounded-xl bg-[#33A7F5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2986C4] disabled:opacity-60 cursor-pointer"
              @click="provisionMutation.mutate()"
            >
              {{ provisionMutation.isPending.value ? "Provisioning..." : "Provision Account" }}
            </button>
            <RouterLink
              v-else
              to="/onboarding/kyc"
              class="inline-flex items-center gap-1.5 rounded-xl bg-[#33A7F5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2986C4]"
            >
              Complete KYC
            </RouterLink>
          </div>
        </div>

        <div class="rounded-2xl bg-[#F4F8FB] p-5 flex flex-col justify-between">
          <p class="text-xs font-medium text-[#5F5F5F]">Total Saved Across Wallets</p>
          <p class="mt-2 text-3xl font-bold text-[#111827] tabular-nums">
            {{ formatNgn(totalWalletMinor) }}
          </p>
          <p class="mt-3 text-xs text-[#7C7C7C]">
            {{ wallets.length }} active wallet{{ wallets.length === 1 ? "" : "s" }} ·
            {{ beneficiaries.length }} beneficiar{{ beneficiaries.length === 1 ? "y" : "ies" }}
          </p>
        </div>
      </section>

      <!-- Tabs: Wallets | Beneficiaries -->
      <div class="flex items-center justify-between border-b border-[#EBEBEB]">
        <div class="flex items-center gap-6">
          <button
            type="button"
            :class="[
              'relative pb-3 text-sm font-medium transition-colors cursor-pointer',
              activeTab === 'WALLETS'
                ? 'font-semibold text-[#111827]'
                : 'text-[#7C7C7C] hover:text-[#111827]',
            ]"
            @click="activeTab = 'WALLETS'"
          >
            Wallets ({{ wallets.length }})
            <span
              v-if="activeTab === 'WALLETS'"
              class="absolute inset-x-0 bottom-0 h-[2.5px] rounded-t-full bg-[#33A7F5]"
            />
          </button>
          <button
            type="button"
            :class="[
              'relative pb-3 text-sm font-medium transition-colors cursor-pointer',
              activeTab === 'BENEFICIARIES'
                ? 'font-semibold text-[#111827]'
                : 'text-[#7C7C7C] hover:text-[#111827]',
            ]"
            @click="activeTab = 'BENEFICIARIES'"
          >
            Beneficiaries ({{ beneficiaries.length }})
            <span
              v-if="activeTab === 'BENEFICIARIES'"
              class="absolute inset-x-0 bottom-0 h-[2.5px] rounded-t-full bg-[#33A7F5]"
            />
          </button>
        </div>
      </div>

      <!-- Wallets Grid (Figma striped Goal Progress Target cards) -->
      <section v-if="activeTab === 'WALLETS'">
        <div
          v-if="wallets.length === 0"
          class="rounded-2xl border border-[#EBEBEB] bg-white py-14 text-center"
        >
          <p class="text-sm font-semibold text-[#111827]">No wallets created yet</p>
          <p class="mt-1 text-xs text-[#9A9A9A]">
            Create a savings wallet to route part of your salary automatically.
          </p>
          <button
            type="button"
            class="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#33A7F5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2986C4] cursor-pointer"
            @click="showWalletModal = true"
          >
            <Plus class="h-3.5 w-3.5" />
            <span>Create Wallet</span>
          </button>
        </div>

        <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div
            v-for="(w, idx) in wallets"
            :key="w.id"
            class="flex flex-col justify-between rounded-2xl border border-[#EBEBEB] bg-white p-5 transition-shadow hover:shadow-sm"
          >
            <div>
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-center gap-3">
                  <span
                    :class="[
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white',
                      walletBadges[idx % walletBadges.length],
                    ]"
                  >
                    <WalletIcon class="h-5 w-5" />
                  </span>
                  <div>
                    <h3 class="text-sm font-semibold text-[#111827]">{{ w.name }}</h3>
                    <p class="text-[11px] text-[#7C7C7C]">Savings Wallet</p>
                  </div>
                </div>
                <button
                  type="button"
                  class="rounded-lg p-1.5 text-[#9A9A9A] hover:bg-rose-50 hover:text-rose-500 cursor-pointer"
                  title="Archive wallet"
                  @click="archiveWalletMutation.mutate(w.id)"
                >
                  <Trash2 class="h-4 w-4" />
                </button>
              </div>

              <p class="mt-4 text-2xl font-bold text-[#111827] tabular-nums">
                {{ formatNgn(w.balanceMinor) }}
              </p>

              <!-- Figma Goal Progress Target with striped dark bar -->
              <div v-if="w.targetAmountMinor" class="mt-4 rounded-xl bg-[#F4F8FB] p-3">
                <div class="flex items-center justify-between text-[11px]">
                  <span class="text-[#5F5F5F]">Target: {{ formatNgn(w.targetAmountMinor) }}</span>
                  <span class="font-semibold text-[#111827]">{{ progressPercent(w) }}%</span>
                </div>
                <div class="relative mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
                  <div
                    class="ps-striped-progress h-full rounded-full transition-all"
                    :style="{ width: `${progressPercent(w)}%` }"
                  />
                </div>
              </div>
            </div>

            <div class="mt-4 flex items-center gap-2 border-t border-[#F2F2F2] pt-3">
              <button
                type="button"
                :disabled="Number(w.balanceMinor) <= 0"
                class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#33A7F5] px-3 py-2 text-xs font-semibold text-white hover:bg-[#2986C4] disabled:opacity-40 cursor-pointer"
                @click="moveWalletTarget = w"
              >
                <ArrowLeftRight class="h-3.5 w-3.5" />
                <span>Move</span>
              </button>
              <RouterLink
                to="/splits"
                class="inline-flex items-center justify-center rounded-xl border border-[#D6EDFD] px-3 py-2 text-xs font-semibold text-[#33A7F5] hover:bg-[#EBF6FE]"
              >
                Split Rule
              </RouterLink>
            </div>
          </div>
        </div>
      </section>

      <!-- Beneficiaries Table -->
      <section v-else class="rounded-2xl border border-[#EBEBEB] bg-white p-5">
        <div v-if="beneficiaries.length === 0" class="py-12 text-center">
          <p class="text-sm font-semibold text-[#111827]">No beneficiaries yet</p>
          <p class="mt-1 text-xs text-[#9A9A9A]">
            Add external bank recipients to disburse part of your salary automatically.
          </p>
          <button
            type="button"
            class="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#33A7F5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2986C4] cursor-pointer"
            @click="showBeneficiaryModal = true"
          >
            <UserPlus class="h-3.5 w-3.5" />
            <span>Add Beneficiary</span>
          </button>
        </div>

        <div v-else class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="border-b border-[#F0F0F0] text-[11px] font-medium text-[#9A9A9A]">
                <th class="pb-3 pr-4">Recipient</th>
                <th class="pb-3 pr-4">Bank</th>
                <th class="pb-3 pr-4">Account Number</th>
                <th class="pb-3 pr-4">Nickname</th>
                <th class="pb-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#F5F5F5]">
              <tr v-for="b in beneficiaries" :key="b.id" class="hover:bg-[#FBFBFB]">
                <td class="py-3.5 pr-4 font-semibold text-[#111827]">{{ b.accountName }}</td>
                <td class="py-3.5 pr-4 text-[#5F5F5F]">
                  <span class="inline-flex items-center gap-1.5">
                    <Building2 class="h-3.5 w-3.5 text-[#9A9A9A]" />
                    {{ b.bankName }}
                  </span>
                </td>
                <td class="py-3.5 pr-4 font-mono text-[#5F5F5F]">{{ b.accountNumberMasked }}</td>
                <td class="py-3.5 pr-4 text-[#7C7C7C]">{{ b.name || "—" }}</td>
                <td class="py-3.5 text-right">
                  <button
                    type="button"
                    class="rounded-lg p-1.5 text-[#9A9A9A] hover:bg-rose-50 hover:text-rose-500 cursor-pointer"
                    title="Remove beneficiary"
                    @click="archiveBeneficiaryMutation.mutate(b.id)"
                  >
                    <Trash2 class="h-4 w-4" />
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <!-- Create Wallet Modal (exact Figma modal style) -->
    <div
      v-if="showWalletModal"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
      @click.self="showWalletModal = false"
    >
      <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <div class="flex items-center justify-between">
          <h3 class="text-base font-semibold text-[#111827]">Create New Wallet</h3>
          <button
            type="button"
            class="rounded-lg p-1 text-[#7C7C7C] hover:bg-[#F5F5F5] cursor-pointer"
            @click="showWalletModal = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <form class="mt-5 space-y-4" @submit.prevent="createWalletMutation.mutate()">
          <div>
            <label class="block text-xs font-medium text-[#414141]">Wallet Name *</label>
            <input
              v-model="walletName"
              type="text"
              required
              placeholder="e.g. Emergency Buffer"
              class="mt-1.5 w-full rounded-xl border border-[#E1E1E1] px-3.5 py-2.5 text-sm text-[#111827] placeholder-[#9A9A9A] focus:border-[#33A7F5] focus:outline-none"
            />
          </div>
          <div>
            <label class="block text-xs font-medium text-[#414141]">
              Target Savings Goal (₦, optional)
            </label>
            <input
              v-model="walletTargetNaira"
              type="number"
              min="0"
              step="100"
              placeholder="e.g. 2500000"
              class="mt-1.5 w-full rounded-xl border border-[#E1E1E1] px-3.5 py-2.5 text-sm text-[#111827] placeholder-[#9A9A9A] focus:border-[#33A7F5] focus:outline-none"
            />
          </div>
          <div class="flex items-center gap-3 pt-2">
            <button
              type="button"
              class="flex-1 rounded-xl border border-[#E1E1E1] py-2.5 text-xs font-semibold text-[#414141] hover:bg-[#F5F5F5] cursor-pointer"
              @click="showWalletModal = false"
            >
              Cancel
            </button>
            <button
              type="submit"
              :disabled="createWalletMutation.isPending.value"
              class="flex-1 rounded-xl bg-[#33A7F5] py-2.5 text-xs font-semibold text-white hover:bg-[#2986C4] disabled:opacity-60 cursor-pointer"
            >
              {{ createWalletMutation.isPending.value ? "Creating..." : "Create Wallet" }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Add Recipient / Beneficiary Modal (exact Figma modal) -->
    <div
      v-if="showBeneficiaryModal"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
      @click.self="showBeneficiaryModal = false"
    >
      <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <div class="flex items-center justify-between">
          <h3 class="text-base font-semibold text-[#111827]">Add Recipient / Beneficiary</h3>
          <button
            type="button"
            class="rounded-lg p-1 text-[#7C7C7C] hover:bg-[#F5F5F5] cursor-pointer"
            @click="showBeneficiaryModal = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <form class="mt-5 space-y-4" @submit.prevent="createBeneficiaryMutation.mutate()">
          <div>
            <label class="block text-xs font-medium text-[#414141]">Bank Name *</label>
            <select
              v-model="selectedBankCode"
              required
              class="mt-1.5 w-full rounded-xl border border-[#E1E1E1] bg-white px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#33A7F5] focus:outline-none"
            >
              <option value="" disabled>Select a bank</option>
              <option v-for="bank in banks" :key="bank.code" :value="bank.code">
                {{ bank.name }}
              </option>
            </select>
          </div>

          <div>
            <label class="block text-xs font-medium text-[#414141]">
              Account Number (10 Digits) *
            </label>
            <div class="mt-1.5 flex gap-2">
              <input
                v-model="beneficiaryAccountNumber"
                type="text"
                maxlength="10"
                required
                placeholder="e.g. 0123456789"
                class="flex-1 rounded-xl border border-[#E1E1E1] px-3.5 py-2.5 text-sm font-mono text-[#111827] placeholder-[#9A9A9A] focus:border-[#33A7F5] focus:outline-none"
              />
              <button
                type="button"
                :disabled="resolvingAccount || !selectedBankCode || beneficiaryAccountNumber.length !== 10"
                class="rounded-xl border border-[#D6EDFD] bg-[#EBF6FE] px-3.5 text-xs font-semibold text-[#1F6493] hover:bg-[#D6EDFD] disabled:opacity-50 cursor-pointer"
                @click="handleResolveAccount"
              >
                {{ resolvingAccount ? "..." : "Verify" }}
              </button>
            </div>
            <p
              v-if="resolvedAccountName"
              class="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[#34C759]"
            >
              <CheckCircle2 class="h-3.5 w-3.5" />
              {{ resolvedAccountName }}
            </p>
          </div>

          <div>
            <label class="block text-xs font-medium text-[#414141]">
              Nickname / Reference Note (optional)
            </label>
            <input
              v-model="beneficiaryNickname"
              type="text"
              placeholder="e.g. Mother's Allowance"
              class="mt-1.5 w-full rounded-xl border border-[#E1E1E1] px-3.5 py-2.5 text-sm text-[#111827] placeholder-[#9A9A9A] focus:border-[#33A7F5] focus:outline-none"
            />
          </div>

          <div class="flex items-center gap-3 pt-2">
            <button
              type="button"
              class="flex-1 rounded-xl border border-[#E1E1E1] py-2.5 text-xs font-semibold text-[#414141] hover:bg-[#F5F5F5] cursor-pointer"
              @click="showBeneficiaryModal = false"
            >
              Cancel
            </button>
            <button
              type="submit"
              :disabled="createBeneficiaryMutation.isPending.value"
              class="flex-1 rounded-xl bg-[#33A7F5] py-2.5 text-xs font-semibold text-white hover:bg-[#2986C4] disabled:opacity-60 cursor-pointer"
            >
              {{ createBeneficiaryMutation.isPending.value ? "Saving..." : "Save Recipient" }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Move Wallet Funds to Salary Modal -->
    <div
      v-if="moveWalletTarget"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
      @click.self="moveWalletTarget = null"
    >
      <div class="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
        <div class="flex items-center justify-between">
          <h3 class="text-base font-semibold text-[#111827]">Move to Salary Account</h3>
          <button
            type="button"
            class="rounded-lg p-1 text-[#7C7C7C] hover:bg-[#F5F5F5] cursor-pointer"
            @click="moveWalletTarget = null"
          >
            <X class="h-4 w-4" />
          </button>
        </div>
        <p class="mt-1 text-xs text-[#7C7C7C]">
          Available in <strong>{{ moveWalletTarget.name }}</strong>:
          {{ formatNgn(moveWalletTarget.balanceMinor) }}
        </p>

        <form class="mt-4 space-y-4" @submit.prevent="moveMutation.mutate()">
          <div>
            <label class="block text-xs font-medium text-[#414141]">Amount (₦)</label>
            <input
              v-model="moveAmountNaira"
              type="number"
              min="1"
              step="1"
              required
              placeholder="e.g. 50000"
              class="mt-1.5 w-full rounded-xl border border-[#E1E1E1] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#33A7F5] focus:outline-none"
            />
          </div>
          <div class="flex items-center gap-3">
            <button
              type="button"
              class="flex-1 rounded-xl border border-[#E1E1E1] py-2.5 text-xs font-semibold text-[#414141] hover:bg-[#F5F5F5] cursor-pointer"
              @click="moveWalletTarget = null"
            >
              Cancel
            </button>
            <button
              type="submit"
              :disabled="moveMutation.isPending.value"
              class="flex-1 rounded-xl bg-[#33A7F5] py-2.5 text-xs font-semibold text-white hover:bg-[#2986C4] disabled:opacity-60 cursor-pointer"
            >
              {{ moveMutation.isPending.value ? "Moving..." : "Move Funds" }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </AppShell>
</template>
