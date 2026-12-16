<script setup lang="ts">
import {
  BENEFICIARY_CATEGORIES,
  WALLET_CATEGORIES,
  formatMinorUnits,
  type BeneficiaryCategory,
  type WalletCategory,
} from "@paysplit/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import {
  ArrowRightLeft,
  Building2,
  Check,
  Copy,
  Plus,
  Search,
  Trash2,
  Users,
  Wallet,
} from "lucide-vue-next";
import { ref } from "vue";
import AppShell from "@/components/AppShell.vue";
import { accountsApi, type WalletDto } from "@/lib/accounts.api";
import { ApiError } from "@/lib/api";
import { useAuthStore } from "@/stores/auth.store";

const auth = useAuthStore();
const queryClient = useQueryClient();

const copied = ref(false);
const bannerError = ref<string | null>(null);
const bannerSuccess = ref<string | null>(null);

// Queries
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
  retry: false,
});

// Provision salary account
const provisionMutation = useMutation({
  mutationFn: () => accountsApi.provisionSalaryAccount(),
  onSuccess: async () => {
    bannerError.value = null;
    bannerSuccess.value = "Dedicated salary collection account is now active.";
    await queryClient.invalidateQueries({ queryKey: ["salary-account"] });
    await queryClient.invalidateQueries({ queryKey: ["wallets"] });
  },
  onError: (err) => {
    bannerError.value = err instanceof ApiError ? err.message : "Could not provision salary account.";
  },
});

// New Wallet form
const showWalletForm = ref(false);
const walletName = ref("");
const walletCategory = ref<WalletCategory>("SAVINGS");
const walletTargetNaira = ref("");
const walletDesc = ref("");

const createWalletMutation = useMutation({
  mutationFn: () =>
    accountsApi.createWallet({
      name: walletName.value,
      category: walletCategory.value,
      description: walletDesc.value || undefined,
      targetAmountMinor: walletTargetNaira.value
        ? Math.round(Number(walletTargetNaira.value) * 100)
        : null,
    }),
  onSuccess: async () => {
    bannerError.value = null;
    bannerSuccess.value = `Wallet "${walletName.value}" created.`;
    walletName.value = "";
    walletTargetNaira.value = "";
    walletDesc.value = "";
    showWalletForm.value = false;
    await queryClient.invalidateQueries({ queryKey: ["wallets"] });
  },
  onError: (err) => {
    bannerError.value = err instanceof ApiError ? err.message : "Could not create wallet.";
  },
});

// Move to Salary form
const movingWallet = ref<WalletDto | null>(null);
const moveAmountNaira = ref("");
const moveNote = ref("");

const moveToSalaryMutation = useMutation({
  mutationFn: () => {
    if (!movingWallet.value) throw new Error("No wallet selected");
    return accountsApi.moveWalletToSalary(movingWallet.value.id, {
      amountMinor: Math.round(Number(moveAmountNaira.value) * 100),
      note: moveNote.value || undefined,
    });
  },
  onSuccess: async () => {
    bannerError.value = null;
    bannerSuccess.value = "Funds moved to your Salary Account.";
    movingWallet.value = null;
    moveAmountNaira.value = "";
    moveNote.value = "";
    await queryClient.invalidateQueries({ queryKey: ["wallets"] });
    await queryClient.invalidateQueries({ queryKey: ["salary-account"] });
  },
  onError: (err) => {
    bannerError.value = err instanceof ApiError ? err.message : "Could not move funds.";
  },
});

const archiveWalletMutation = useMutation({
  mutationFn: (id: string) => accountsApi.archiveWallet(id),
  onSuccess: async () => {
    bannerError.value = null;
    await queryClient.invalidateQueries({ queryKey: ["wallets"] });
  },
  onError: (err) => {
    bannerError.value = err instanceof ApiError ? err.message : "Could not archive wallet.";
  },
});

// New Beneficiary form
const showBeneficiaryForm = ref(false);
const benName = ref("");
const benCategory = ref<BeneficiaryCategory>("FAMILY");
const benBankCode = ref("");
const benBankName = ref("");
const benAccountNumber = ref("");
const benAccountName = ref("");
const benNarration = ref("");

function onBankSelect(event: Event) {
  const code = (event.target as HTMLSelectElement).value;
  benBankCode.value = code;
  const found = banksQuery.data.value?.banks.find((b) => b.code === code);
  benBankName.value = found?.name ?? "";
}

const resolveMutation = useMutation({
  mutationFn: () =>
    accountsApi.resolveBankAccount({
      accountNumber: benAccountNumber.value,
      bankCode: benBankCode.value,
    }),
  onSuccess: (res) => {
    bannerError.value = null;
    benAccountName.value = res.account.accountName;
  },
  onError: (err) => {
    bannerError.value = err instanceof ApiError ? err.message : "Account lookup failed.";
  },
});

const createBeneficiaryMutation = useMutation({
  mutationFn: () =>
    accountsApi.createBeneficiary({
      name: benName.value,
      category: benCategory.value,
      bankCode: benBankCode.value,
      bankName: benBankName.value || benBankCode.value,
      accountNumber: benAccountNumber.value,
      accountName: benAccountName.value,
      narration: benNarration.value || undefined,
    }),
  onSuccess: async () => {
    bannerError.value = null;
    bannerSuccess.value = `Beneficiary "${benName.value}" added.`;
    benName.value = "";
    benAccountNumber.value = "";
    benAccountName.value = "";
    benNarration.value = "";
    showBeneficiaryForm.value = false;
    await queryClient.invalidateQueries({ queryKey: ["beneficiaries"] });
  },
  onError: (err) => {
    bannerError.value = err instanceof ApiError ? err.message : "Could not add beneficiary.";
  },
});

const archiveBeneficiaryMutation = useMutation({
  mutationFn: (id: string) => accountsApi.archiveBeneficiary(id),
  onSuccess: async () => {
    await queryClient.invalidateQueries({ queryKey: ["beneficiaries"] });
  },
  onError: (err) => {
    bannerError.value = err instanceof ApiError ? err.message : "Could not remove beneficiary.";
  },
});

async function copyAccountNumber(num: string) {
  await navigator.clipboard.writeText(num);
  copied.value = true;
  setTimeout(() => {
    copied.value = false;
  }, 2000);
}
</script>

<template>
  <AppShell>
    <div class="space-y-6">
      <!-- Feedback banners -->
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

      <!-- Dedicated Salary Collection Account Hero -->
      <section class="rounded-2xl bg-[#071B34] p-6 text-white shadow-sm">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p class="text-xs font-medium uppercase tracking-wider text-sky-300">
              Dedicated Salary Collection Account
            </p>
            <p class="mt-2 text-3xl font-bold tracking-tight">
              {{ formatMinorUnits(salaryQuery.data.value?.salaryAccount?.balanceMinor ?? 0) }}
            </p>
            <p class="mt-1 text-sm text-slate-300">
              Receive your salary here — PaySplit automatically splits confirmed deposits based on
              your rules.
            </p>
          </div>

          <div
            v-if="salaryQuery.data.value?.salaryAccount"
            class="rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-sm backdrop-blur"
          >
            <div class="flex items-center gap-2 text-xs text-sky-200">
              <Building2 class="h-4 w-4" />
              <span>{{ salaryQuery.data.value.salaryAccount.bankName }}</span>
            </div>
            <div class="mt-1 flex items-center gap-2">
              <span class="font-mono text-lg font-bold tracking-wider">
                {{ salaryQuery.data.value.salaryAccount.accountNumber }}
              </span>
              <button
                type="button"
                class="rounded-md bg-white/10 p-1.5 hover:bg-white/20 cursor-pointer"
                aria-label="Copy account number"
                @click="copyAccountNumber(salaryQuery.data.value.salaryAccount.accountNumber)"
              >
                <Check v-if="copied" class="h-4 w-4 text-emerald-300" />
                <Copy v-else class="h-4 w-4 text-white" />
              </button>
            </div>
            <p class="mt-0.5 text-xs text-slate-300">
              {{ salaryQuery.data.value.salaryAccount.accountName }}
            </p>
          </div>

          <div v-else class="flex flex-col items-end gap-2">
            <button
              v-if="auth.isKycApproved"
              type="button"
              :disabled="provisionMutation.isPending.value"
              class="rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-400 disabled:opacity-60 cursor-pointer"
              @click="provisionMutation.mutate()"
            >
              {{
                provisionMutation.isPending.value
                  ? "Provisioning..."
                  : "Provision Salary Account"
              }}
            </button>
            <RouterLink
              v-else
              to="/onboarding/kyc"
              class="rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-300"
            >
              Complete KYC to unlock account
            </RouterLink>
          </div>
        </div>
      </section>

      <!-- Savings Wallets Section -->
      <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-lg font-semibold text-slate-900">Savings Wallets</h2>
            <p class="text-sm text-slate-500">
              Total saved:
              <span class="font-semibold text-slate-900">
                {{ formatMinorUnits(walletsQuery.data.value?.totalWalletBalanceMinor ?? 0) }}
              </span>
            </p>
          </div>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2 text-sm font-semibold text-white hover:bg-sky-600 cursor-pointer"
            @click="showWalletForm = !showWalletForm"
          >
            <Plus class="h-4 w-4" />
            <span>New Wallet</span>
          </button>
        </div>

        <!-- Create Wallet Form -->
        <form
          v-if="showWalletForm"
          class="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2"
          @submit.prevent="createWalletMutation.mutate()"
        >
          <div>
            <label class="block text-xs font-medium text-slate-700">Wallet Name</label>
            <input
              v-model="walletName"
              required
              placeholder="e.g. Emergency Fund"
              class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-700">Category</label>
            <select
              v-model="walletCategory"
              class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option v-for="cat in WALLET_CATEGORIES" :key="cat" :value="cat">
                {{ cat }}
              </option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-700">
              Savings Target (NGN, optional)
            </label>
            <input
              v-model="walletTargetNaira"
              type="number"
              min="1"
              step="any"
              placeholder="e.g. 500000"
              class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-700">Description (optional)</label>
            <input
              v-model="walletDesc"
              placeholder="6 months of living expenses"
              class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div class="sm:col-span-2 flex justify-end gap-2">
            <button
              type="button"
              class="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 cursor-pointer"
              @click="showWalletForm = false"
            >
              Cancel
            </button>
            <button
              type="submit"
              :disabled="createWalletMutation.isPending.value"
              class="rounded-lg bg-sky-500 px-4 py-1.5 text-sm font-semibold text-white hover:bg-sky-600 disabled:opacity-60 cursor-pointer"
            >
              {{ createWalletMutation.isPending.value ? "Creating..." : "Create Wallet" }}
            </button>
          </div>
        </form>

        <!-- Wallets Grid -->
        <div
          v-if="!walletsQuery.data.value?.wallets.length"
          class="mt-6 rounded-xl border border-dashed border-slate-200 p-8 text-center"
        >
          <Wallet class="mx-auto h-8 w-8 text-slate-400" />
          <p class="mt-2 text-sm font-medium text-slate-700">No savings wallets yet</p>
          <p class="mt-1 text-xs text-slate-500">
            Create wallets for Rent, Emergency, Education, or Savings, then attach split rules.
          </p>
        </div>

        <div v-else class="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div
            v-for="w in walletsQuery.data.value.wallets"
            :key="w.id"
            class="flex flex-col justify-between rounded-xl border border-slate-200 p-4"
          >
            <div>
              <div class="flex items-start justify-between gap-2">
                <div>
                  <span
                    class="inline-block rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700"
                  >
                    {{ w.category }}
                  </span>
                  <h3 class="mt-1.5 text-base font-semibold text-slate-900">{{ w.name }}</h3>
                </div>
                <button
                  type="button"
                  title="Archive wallet"
                  class="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                  @click="archiveWalletMutation.mutate(w.id)"
                >
                  <Trash2 class="h-4 w-4" />
                </button>
              </div>
              <p class="mt-3 text-2xl font-bold text-slate-900">
                {{ formatMinorUnits(w.balanceMinor) }}
              </p>

              <div v-if="w.targetAmountMinor" class="mt-3">
                <div class="flex justify-between text-xs text-slate-500">
                  <span>Target: {{ formatMinorUnits(w.targetAmountMinor) }}</span>
                  <span>{{ w.progressPercent ?? 0 }}%</span>
                </div>
                <div class="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    class="h-full rounded-full bg-sky-500 transition-all"
                    :style="{ width: `${w.progressPercent ?? 0}%` }"
                  />
                </div>
              </div>
            </div>

            <div class="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
              <span class="text-xs text-slate-500">
                {{ w.hasSplitRule ? `Rule: ${w.splitRuleStatus}` : "No split rule" }}
              </span>
              <button
                type="button"
                :disabled="w.balanceMinor <= 0 || !auth.isKycApproved"
                class="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                @click="movingWallet = w"
              >
                <ArrowRightLeft class="h-3.5 w-3.5" />
                <span>Move to Salary</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Move to Salary inline panel -->
        <form
          v-if="movingWallet"
          class="mt-4 rounded-xl border border-sky-200 bg-sky-50/50 p-4"
          @submit.prevent="moveToSalaryMutation.mutate()"
        >
          <p class="text-sm font-semibold text-slate-900">
            Move funds from {{ movingWallet.name }} to Salary Account
          </p>
          <p class="text-xs text-slate-600">
            Available: {{ formatMinorUnits(movingWallet.balanceMinor) }}
          </p>
          <div class="mt-3 grid gap-3 sm:grid-cols-2">
            <input
              v-model="moveAmountNaira"
              type="number"
              min="1"
              step="any"
              required
              placeholder="Amount in NGN"
              class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
            <input
              v-model="moveNote"
              placeholder="Optional note"
              class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div class="mt-3 flex justify-end gap-2">
            <button
              type="button"
              class="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 cursor-pointer"
              @click="movingWallet = null"
            >
              Cancel
            </button>
            <button
              type="submit"
              :disabled="moveToSalaryMutation.isPending.value"
              class="rounded-lg bg-sky-500 px-4 py-1.5 text-sm font-semibold text-white hover:bg-sky-600 cursor-pointer"
            >
              {{ moveToSalaryMutation.isPending.value ? "Moving..." : "Confirm Move" }}
            </button>
          </div>
        </form>
      </section>

      <!-- Beneficiaries Section -->
      <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-lg font-semibold text-slate-900">Beneficiaries</h2>
            <p class="text-sm text-slate-500">
              People and external bank accounts that receive automated salary transfers.
            </p>
          </div>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
            @click="showBeneficiaryForm = !showBeneficiaryForm"
          >
            <Plus class="h-4 w-4" />
            <span>Add Beneficiary</span>
          </button>
        </div>

        <form
          v-if="showBeneficiaryForm"
          class="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2"
          @submit.prevent="createBeneficiaryMutation.mutate()"
        >
          <div>
            <label class="block text-xs font-medium text-slate-700">Nickname / Label</label>
            <input
              v-model="benName"
              required
              placeholder="e.g. Mum, Landlord"
              class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-700">Category</label>
            <select
              v-model="benCategory"
              class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option v-for="cat in BENEFICIARY_CATEGORIES" :key="cat" :value="cat">
                {{ cat }}
              </option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-700">Bank</label>
            <select
              v-if="banksQuery.data.value?.banks.length"
              :value="benBankCode"
              required
              class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              @change="onBankSelect"
            >
              <option value="" disabled>Select bank</option>
              <option v-for="b in banksQuery.data.value.banks" :key="b.code" :value="b.code">
                {{ b.name }}
              </option>
            </select>
            <div v-else class="mt-1 grid grid-cols-2 gap-2">
              <input
                v-model="benBankName"
                required
                placeholder="Bank name (e.g. GTBank)"
                class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
              <input
                v-model="benBankCode"
                required
                placeholder="Bank code (e.g. 058)"
                class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-700">Account Number (10 digits)</label>
            <div class="mt-1 flex gap-2">
              <input
                v-model="benAccountNumber"
                required
                maxlength="10"
                pattern="\d{10}"
                placeholder="0123456789"
                class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm"
              />
              <button
                type="button"
                :disabled="!benBankCode || benAccountNumber.length !== 10 || resolveMutation.isPending.value"
                class="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                @click="resolveMutation.mutate()"
              >
                <Search class="h-3.5 w-3.5" />
                <span>Verify</span>
              </button>
            </div>
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-700">Account Holder Name</label>
            <input
              v-model="benAccountName"
              required
              placeholder="Verified account name"
              class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-700">Default Narration (optional)</label>
            <input
              v-model="benNarration"
              placeholder="Monthly family support"
              class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div class="sm:col-span-2 flex justify-end gap-2">
            <button
              type="button"
              class="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 cursor-pointer"
              @click="showBeneficiaryForm = false"
            >
              Cancel
            </button>
            <button
              type="submit"
              :disabled="createBeneficiaryMutation.isPending.value"
              class="rounded-lg bg-slate-900 px-4 py-1.5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              {{ createBeneficiaryMutation.isPending.value ? "Saving..." : "Save Beneficiary" }}
            </button>
          </div>
        </form>

        <div
          v-if="!beneficiariesQuery.data.value?.beneficiaries.length"
          class="mt-6 rounded-xl border border-dashed border-slate-200 p-8 text-center"
        >
          <Users class="mx-auto h-8 w-8 text-slate-400" />
          <p class="mt-2 text-sm font-medium text-slate-700">No beneficiaries added yet</p>
          <p class="mt-1 text-xs text-slate-500">
            Add family members, landlords, or personal bank accounts to include them in your split
            rules.
          </p>
        </div>

        <ul v-else class="mt-4 divide-y divide-slate-100">
          <li
            v-for="b in beneficiariesQuery.data.value.beneficiaries"
            :key="b.id"
            class="flex flex-wrap items-center justify-between gap-3 py-3.5"
          >
            <div>
              <div class="flex items-center gap-2">
                <p class="text-sm font-semibold text-slate-900">{{ b.name }}</p>
                <span class="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  {{ b.category }}
                </span>
              </div>
              <p class="mt-0.5 text-xs text-slate-500">
                {{ b.accountName }} · {{ b.bankName }} ({{ b.accountNumberMasked }})
              </p>
            </div>
            <div class="flex items-center gap-3">
              <span class="text-xs text-slate-500">
                {{ b.hasSplitRule ? `Rule: ${b.splitRuleStatus}` : "No split rule" }}
              </span>
              <button
                type="button"
                title="Remove beneficiary"
                class="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                @click="archiveBeneficiaryMutation.mutate(b.id)"
              >
                <Trash2 class="h-4 w-4" />
              </button>
            </div>
          </li>
        </ul>
      </section>
    </div>
  </AppShell>
</template>
