<script setup lang="ts">
import type { BeneficiaryCategory, WalletCategory } from "@paysplit/shared";
import { formatMinorUnits } from "@paysplit/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  HeartPulse,
  Loader2,
  Pencil,
  Plane,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
  Upload,
  Wallet as WalletIcon,
  X,
} from "lucide-vue-next";
import { computed, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import AppShell from "@/components/AppShell.vue";
import { accountsApi, type BeneficiaryDto, type WalletDto } from "@/lib/accounts.api";
import { activityApi, type TransactionDto } from "@/lib/activity.api";
import { ApiError } from "@/lib/api";
import { splitsApi } from "@/lib/splits.api";

const route = useRoute();
const router = useRouter();
const queryClient = useQueryClient();

const activeTab = ref<"WALLET" | "BENEFICIARY">(
  route.query.tab === "beneficiaries" ? "BENEFICIARY" : "WALLET"
);
const selectedWalletId = ref<string | null>(
  typeof route.query.wallet === "string" ? route.query.wallet : null
);
const selectedBeneficiaryId = ref<string | null>(
  typeof route.query.beneficiary === "string" ? route.query.beneficiary : null
);
const selectedTx = ref<TransactionDto | null>(null);

watch(
  () => route.query,
  (q) => {
    if (q.tab === "beneficiaries") {
      activeTab.value = "BENEFICIARY";
      selectedWalletId.value = null;
      selectedBeneficiaryId.value = typeof q.beneficiary === "string" && q.beneficiary ? q.beneficiary : null;
    } else if (typeof q.wallet === "string" && q.wallet) {
      activeTab.value = "WALLET";
      selectedWalletId.value = q.wallet;
      selectedBeneficiaryId.value = null;
    }
  }
);

watch([activeTab, selectedWalletId, selectedBeneficiaryId], ([tab, walletId, beneficiaryId]) => {
  const nextQuery: Record<string, string> = {};
  if (tab === "BENEFICIARY") {
    nextQuery.tab = "beneficiaries";
    if (beneficiaryId) {
      nextQuery.beneficiary = beneficiaryId;
    }
  } else if (walletId) {
    nextQuery.wallet = walletId;
  }
  const same =
    (route.query.tab ?? undefined) === nextQuery.tab &&
    (route.query.wallet ?? undefined) === nextQuery.wallet &&
    (route.query.beneficiary ?? undefined) === nextQuery.beneficiary;
  if (!same) {
    void router.replace({ query: nextQuery });
  }
});

const errorBanner = ref("");
const successBanner = ref("");
const copiedAccount = ref(false);

// Filters & pagination
const walletActivitySearch = ref("");
const walletActivityFilter = ref<"ALL" | "IN" | "OUT">("ALL");
const walletDetailFilter = ref<"ALL" | "ALLOCATED" | "MOVED">("ALL");
const walletPage = ref(1);
const pageSize = 8;

const benSearch = ref("");
const benStatusFilter = ref<"ALL" | "ACTIVE" | "PAUSED">("ALL");

// Create Wallet modal
const showWalletModal = ref(false);
const walletName = ref("");
const walletCategory = ref<WalletCategory>("SAVINGS");
const walletTargetNaira = ref("");
const noTargetAmount = ref(false);
const walletAccent = ref<"green" | "orange" | "purple" | "blue">("green");

// Add Beneficiary modal
const showBeneficiaryModal = ref(false);
const selectedBankCode = ref("");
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
  selectedBankCode.value = "";
  resolvedAccountName.value = "";
  bankDropdownOpen.value = true;
  if (bankListRef.value) {
    bankListRef.value.scrollTop = 0;
  }
}

function selectBank(bank: { code: string; name: string }) {
  selectedBankCode.value = bank.code;
  bankSearch.value = bank.name;
  bankDropdownOpen.value = false;
}

function closeBankDropdownSoon() {
  window.setTimeout(() => {
    bankDropdownOpen.value = false;
  }, 150);
}
const beneficiaryAccountNumber = ref("");
const beneficiaryCategory = ref<BeneficiaryCategory>("FAMILY");
const beneficiaryNarration = ref("");
const resolvedAccountName = ref("");
const resolvingAccount = ref(false);

// Move Wallet to Salary modal
const showMoveModal = ref(false);
const moveAmountNaira = ref("");

// Edit Wallet modal
const showEditWalletModal = ref(false);
const editWalletName = ref("");
const editWalletCategory = ref<WalletCategory>("SAVINGS");
const editWalletTargetNaira = ref("");

// Edit Beneficiary modal
const editingBeneficiary = ref<BeneficiaryDto | null>(null);
const editBenName = ref("");
const editBenCategory = ref<BeneficiaryCategory>("FAMILY");
const editBenNarration = ref("");

function openEditWalletModal(w: WalletDto) {
  editWalletName.value = w.name;
  editWalletCategory.value = w.category;
  editWalletTargetNaira.value = w.targetAmountMinor
    ? String(Math.round(Number(w.targetAmountMinor) / 100))
    : "";
  showEditWalletModal.value = true;
}

function openEditBeneficiaryModal(b: BeneficiaryDto) {
  editingBeneficiary.value = b;
  editBenName.value = b.name;
  editBenCategory.value = b.category;
  editBenNarration.value = b.narration ?? "";
}

const updateWalletMutation = useMutation({
  mutationFn: () => {
    if (!selectedWallet.value) throw new Error("No wallet selected");
    const parsedTarget = Number(editWalletTargetNaira.value.replace(/[^0-9.]/g, ""));
    return accountsApi.updateWallet(selectedWallet.value.id, {
      name: editWalletName.value.trim(),
      category: editWalletCategory.value,
      targetAmountMinor:
        Number.isFinite(parsedTarget) && parsedTarget > 0 ? Math.round(parsedTarget * 100) : null,
    });
  },
  onSuccess: () => {
    showEditWalletModal.value = false;
    errorBanner.value = "";
    successBanner.value = "Wallet updated successfully.";
    void queryClient.invalidateQueries({ queryKey: ["wallets"] });
  },
  onError: (err) => {
    errorBanner.value = err instanceof ApiError ? err.message : "Could not update wallet.";
  },
});

const updateBeneficiaryMutation = useMutation({
  mutationFn: () => {
    if (!editingBeneficiary.value) throw new Error("No beneficiary selected");
    return accountsApi.updateBeneficiary(editingBeneficiary.value.id, {
      name: editBenName.value.trim(),
      category: editBenCategory.value,
      narration: editBenNarration.value.trim() || null,
    });
  },
  onSuccess: () => {
    editingBeneficiary.value = null;
    errorBanner.value = "";
    successBanner.value = "Beneficiary updated successfully.";
    void queryClient.invalidateQueries({ queryKey: ["beneficiaries"] });
  },
  onError: (err) => {
    errorBanner.value = err instanceof ApiError ? err.message : "Could not update beneficiary.";
  },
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

const rulesQuery = useQuery({
  queryKey: ["split-rules"],
  queryFn: () => splitsApi.listRules(),
});

const txQuery = useQuery({
  queryKey: ["transactions", "destinations"],
  queryFn: () => activityApi.listTransactions({ limit: 100 }),
});

const wallets = computed(() => walletsQuery.data.value?.wallets ?? []);
const beneficiaries = computed(() => beneficiariesQuery.data.value?.beneficiaries ?? []);
const banks = computed(() => banksQuery.data.value?.banks ?? []);
const rules = computed(() => rulesQuery.data.value?.rules ?? []);
const allTransactions = computed(() => txQuery.data.value?.transactions ?? []);

const selectedWallet = computed(
  () => wallets.value.find((w) => w.id === selectedWalletId.value) ?? null
);
const walletCarouselRef = ref<HTMLElement | null>(null);
function scrollWalletCarousel(direction: -1 | 1) {
  const el = walletCarouselRef.value;
  if (!el) return;
  el.scrollBy({ left: direction * Math.max(el.clientWidth * 0.85, 300), behavior: "smooth" });
}
const selectedBeneficiary = computed(
  () => beneficiaries.value.find((b) => b.id === selectedBeneficiaryId.value) ?? null
);

// Wallet activity filtering
const walletActivityRows = computed(() => {
  let rows = allTransactions.value.filter(
    (t) =>
      t.type === "WALLET_ALLOCATION" ||
      t.type === "WALLET_TO_SALARY" ||
      t.type === "SALARY_IN"
  );
  if (walletActivityFilter.value === "IN") {
    rows = rows.filter((t) => t.type === "WALLET_ALLOCATION" || t.type === "SALARY_IN");
  } else if (walletActivityFilter.value === "OUT") {
    rows = rows.filter((t) => t.type === "WALLET_TO_SALARY");
  }
  const q = walletActivitySearch.value.trim().toLowerCase();
  if (q) {
    rows = rows.filter(
      (t) =>
        t.reference.toLowerCase().includes(q) ||
        (t.destinationLabel ?? "").toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    );
  }
  return rows;
});

const walletTotalPages = computed(() =>
  Math.max(1, Math.ceil(walletActivityRows.value.length / pageSize))
);

const paginatedWalletActivity = computed(() => {
  const start = (walletPage.value - 1) * pageSize;
  return walletActivityRows.value.slice(start, start + pageSize);
});

watch([walletActivitySearch, walletActivityFilter], () => {
  walletPage.value = 1;
});

// Detail view transactions
const selectedWalletTransactions = computed(() => {
  if (!selectedWallet.value) return [];
  const name = selectedWallet.value.name.toLowerCase();
  let rows = allTransactions.value.filter(
    (t) =>
      (t.destinationLabel ?? "").toLowerCase().includes(name) ||
      t.description.toLowerCase().includes(name)
  );
  if (walletDetailFilter.value === "ALLOCATED") {
    rows = rows.filter((t) => t.type === "WALLET_ALLOCATION");
  } else if (walletDetailFilter.value === "MOVED") {
    rows = rows.filter((t) => t.type === "WALLET_TO_SALARY");
  }
  return rows;
});

const selectedWalletTotalAllocated = computed(() =>
  selectedWalletTransactions.value
    .filter((t) => t.type === "WALLET_ALLOCATION")
    .reduce((sum, t) => sum + Number(t.amountMinor), 0)
);

const selectedWalletTotalMoved = computed(() =>
  selectedWalletTransactions.value
    .filter((t) => t.type === "WALLET_TO_SALARY")
    .reduce((sum, t) => sum + Number(t.amountMinor), 0)
);

const selectedWalletLinkedRule = computed(() => {
  if (!selectedWallet.value) return null;
  return rules.value.find((r) => r.walletId === selectedWallet.value!.id) ?? null;
});

// Beneficiaries filtering
const filteredBeneficiaries = computed(() => {
  const q = benSearch.value.trim().toLowerCase();
  return beneficiaries.value.filter((b) => {
    const linked = rules.value.find((r) => r.beneficiaryId === b.id);
    if (benStatusFilter.value === "ACTIVE" && linked?.status !== "ACTIVE") return false;
    if (benStatusFilter.value === "PAUSED" && linked?.status !== "PAUSED") return false;
    if (!q) return true;
    return (
      b.name.toLowerCase().includes(q) ||
      b.bankName.toLowerCase().includes(q) ||
      b.accountNumberMasked.toLowerCase().includes(q)
    );
  });
});

const selectedBeneficiaryTransactions = computed(() => {
  if (!selectedBeneficiary.value) return [];
  const name = selectedBeneficiary.value.name.toLowerCase();
  return allTransactions.value.filter(
    (t) =>
      t.type === "BENEFICIARY_TRANSFER" &&
      ((t.destinationLabel ?? "").toLowerCase().includes(name) ||
        t.description.toLowerCase().includes(name))
  );
});

const selectedBeneficiaryTotalAllocated = computed(() =>
  selectedBeneficiaryTransactions.value.reduce((sum, t) => sum + Number(t.amountMinor), 0)
);

const selectedBeneficiaryLinkedRule = computed(() => {
  if (!selectedBeneficiary.value) return null;
  return rules.value.find((r) => r.beneficiaryId === selectedBeneficiary.value!.id) ?? null;
});

const WALLET_CATEGORIES: Array<{ value: WalletCategory; label: string }> = [
  { value: "SAVINGS", label: "Savings" },
  { value: "EMERGENCY", label: "Emergency" },
  { value: "INVESTMENT", label: "Investment" },
  { value: "RENT", label: "Rent" },
  { value: "BILLS", label: "Bills" },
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

const ACCENT_THEMES = [
  {
    key: "green" as const,
    label: "Green",
    gradient: "from-[#E8F8EE] via-[#F7FCF9] to-white",
    iconBg: "bg-[#16A34A]",
    dot: "bg-[#16A34A]",
    icon: Plane,
  },
  {
    key: "orange" as const,
    label: "Orange",
    gradient: "from-[#FFEFE9] via-[#FFF8F5] to-white",
    iconBg: "bg-[#FF5722]",
    dot: "bg-[#FF5722]",
    icon: HeartPulse,
  },
  {
    key: "purple" as const,
    label: "Purple",
    gradient: "from-[#F3ECFF] via-[#FAF7FF] to-white",
    iconBg: "bg-[#8B3DFF]",
    dot: "bg-[#8B3DFF]",
    icon: ShoppingBag,
  },
  {
    key: "blue" as const,
    label: "Blue",
    gradient: "from-[#E8F4FE] via-[#F6FBFF] to-white",
    iconBg: "bg-[#33A7F5]",
    dot: "bg-[#33A7F5]",
    icon: WalletIcon,
  },
];

function walletTheme(index: number) {
  return ACCENT_THEMES[index % ACCENT_THEMES.length]!;
}

function formatNgn(minor: string | number) {
  return formatMinorUnits(Number(minor), "NGN");
}

function formatShortDate(iso: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(iso));
}

function formatTableDate(iso: string) {
  const d = new Date(iso);
  const datePart = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
  const timePart = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
    .format(d)
    .replace(" ", "");
  return `${datePart} | ${timePart}`;
}

function progressPercent(w: WalletDto): number {
  if (!w.targetAmountMinor || Number(w.targetAmountMinor) <= 0) return 0;
  return Math.min(100, Math.round((Number(w.balanceMinor) / Number(w.targetAmountMinor)) * 100));
}

function categoryDisplay(cat: string): string {
  return cat.charAt(0) + cat.slice(1).toLowerCase();
}

function copyText(text: string) {
  void navigator.clipboard.writeText(text);
  copiedAccount.value = true;
  setTimeout(() => (copiedAccount.value = false), 1800);
}

watch([selectedBankCode, beneficiaryAccountNumber], async ([code, num]) => {
  const digits = num.replace(/\D/g, "");
  resolvedAccountName.value = "";
  if (!code || digits.length !== 10) return;
  resolvingAccount.value = true;
  errorBanner.value = "";
  try {
    const res = await accountsApi.resolveBankAccount({ bankCode: code, accountNumber: digits });
    resolvedAccountName.value = res.account.accountName;
  } catch (err) {
    errorBanner.value =
      err instanceof ApiError ? err.message : "Could not verify bank account.";
  } finally {
    resolvingAccount.value = false;
  }
});

const createWalletMutation = useMutation({
  mutationFn: () => {
    const parsedTarget = Number(walletTargetNaira.value.replace(/[^0-9.]/g, ""));
    return accountsApi.createWallet({
      name: walletName.value.trim(),
      category: walletCategory.value,
      targetAmountMinor:
        !noTargetAmount.value && Number.isFinite(parsedTarget) && parsedTarget > 0
          ? Math.round(parsedTarget * 100)
          : null,
    });
  },
  onSuccess: () => {
    walletName.value = "";
    walletTargetNaira.value = "";
    noTargetAmount.value = false;
    showWalletModal.value = false;
    errorBanner.value = "";
    successBanner.value = "Wallet created successfully.";
    void queryClient.invalidateQueries({ queryKey: ["wallets"] });
  },
  onError: (err) => {
    errorBanner.value = err instanceof ApiError ? err.message : "Could not create wallet.";
  },
});

const createBeneficiaryMutation = useMutation({
  mutationFn: () => {
    const bank = banks.value.find((b) => b.code === selectedBankCode.value);
    const digits = beneficiaryAccountNumber.value.replace(/\D/g, "");
    return accountsApi.createBeneficiary({
      name: resolvedAccountName.value,
      category: beneficiaryCategory.value,
      bankName: bank?.name ?? "Bank",
      bankCode: selectedBankCode.value,
      accountNumber: digits,
      accountName: resolvedAccountName.value,
      narration: beneficiaryNarration.value.trim() || undefined,
    });
  },
  onSuccess: () => {
    selectedBankCode.value = "";
    bankSearch.value = "";
    bankDropdownOpen.value = false;
    beneficiaryAccountNumber.value = "";
    beneficiaryNarration.value = "";
    resolvedAccountName.value = "";
    showBeneficiaryModal.value = false;
    errorBanner.value = "";
    successBanner.value = "Beneficiary added successfully.";
    void queryClient.invalidateQueries({ queryKey: ["beneficiaries"] });
  },
  onError: (err) => {
    errorBanner.value = err instanceof ApiError ? err.message : "Could not save beneficiary.";
  },
});

const deleteBeneficiaryMutation = useMutation({
  mutationFn: (id: string) => accountsApi.archiveBeneficiary(id),
  onSuccess: () => {
    successBanner.value = "Beneficiary removed.";
    if (selectedBeneficiaryId.value) selectedBeneficiaryId.value = null;
    void queryClient.invalidateQueries({ queryKey: ["beneficiaries"] });
  },
  onError: (err) => {
    errorBanner.value = err instanceof ApiError ? err.message : "Could not remove beneficiary.";
  },
});

const moveWalletMutation = useMutation({
  mutationFn: () => {
    if (!selectedWallet.value) throw new Error("No wallet selected");
    const naira = Number(moveAmountNaira.value.replace(/[^0-9.]/g, ""));
    return accountsApi.moveWalletToSalary(selectedWallet.value.id, {
      amountMinor: Math.round(naira * 100),
    });
  },
  onSuccess: () => {
    moveAmountNaira.value = "";
    showMoveModal.value = false;
    successBanner.value = "Funds moved back to your salary account.";
    void Promise.all([
      queryClient.invalidateQueries({ queryKey: ["wallets"] }),
      queryClient.invalidateQueries({ queryKey: ["salary-account"] }),
      queryClient.invalidateQueries({ queryKey: ["transactions"] }),
    ]);
  },
  onError: (err) => {
    errorBanner.value = err instanceof ApiError ? err.message : "Could not move funds.";
  },
});

function openWalletDetail(w: WalletDto) {
  selectedBeneficiaryId.value = null;
  selectedWalletId.value = w.id;
}

function openBeneficiaryDetail(b: BeneficiaryDto) {
  selectedWalletId.value = null;
  selectedBeneficiaryId.value = b.id;
}
</script>

<template>
  <AppShell>
    <div class="space-y-6">
      <!-- Page Header + Dynamic Breadcrumb (exact Figma) -->
      <div>
        <h1 class="text-[22px] leading-[28px] font-semibold tracking-[-0.015em] text-[#101828]">
          Destinations
        </h1>
        <p class="mt-1 text-[13px] text-[#98A2B3]">
          <RouterLink to="/dashboard" class="text-[#33A7F5] hover:underline">Dashboard</RouterLink>
          <span class="mx-1.5 text-[#D0D5DD]">/</span>
          <button
            v-if="selectedWallet || selectedBeneficiary"
            type="button"
            class="text-[#33A7F5] hover:underline cursor-pointer"
            @click="
              selectedWalletId = null;
              selectedBeneficiaryId = null;
            "
          >
            Destinations
          </button>
          <span v-else class="text-[#667085]">Destinations</span>
          <template v-if="selectedWallet">
            <span class="mx-1.5 text-[#D0D5DD]">/</span>
            <span class="text-[#667085]">{{ selectedWallet.name }}</span>
          </template>
          <template v-else-if="selectedBeneficiary">
            <span class="mx-1.5 text-[#D0D5DD]">/</span>
            <span class="text-[#667085]">{{ selectedBeneficiary.name }}</span>
          </template>
        </p>
      </div>

      <!-- Status Banners -->
      <div
        v-if="errorBanner"
        class="rounded-[14px] border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-700"
      >
        {{ errorBanner }}
      </div>
      <div
        v-if="successBanner"
        class="rounded-[14px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-700"
      >
        {{ successBanner }}
      </div>

      <!-- ==================== VIEW A: WALLET DETAIL (exact Figma) ==================== -->
      <section
        v-if="selectedWallet"
        class="space-y-6 rounded-[24px] border border-[#F0F2F5] bg-white p-6"
      >
        <!-- Detail Top Row -->
        <div class="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            class="inline-flex items-center gap-2 text-[17px] font-semibold text-[#101828] hover:text-[#33A7F5] cursor-pointer"
            @click="selectedWalletId = null"
          >
            <ArrowLeft class="h-4 w-4" />
            <span>{{ selectedWallet.name }}</span>
          </button>

          <div class="flex items-center gap-3">
            <button
              type="button"
              class="inline-flex h-[40px] items-center gap-2 rounded-[10px] border border-[#EAECF0] bg-white px-3.5 text-[13px] font-medium text-[#344054] hover:bg-[#F5F6F8] cursor-pointer"
              @click="openEditWalletModal(selectedWallet)"
            >
              <Pencil class="h-3.5 w-3.5" />
              <span>Edit Wallet</span>
            </button>
            <button
              type="button"
              :disabled="Number(selectedWallet.balanceMinor) <= 0"
              class="inline-flex h-[40px] items-center gap-2 rounded-[10px] bg-[#33A7F5] px-4 text-[13px] font-medium text-white hover:bg-[#2986C4] disabled:opacity-50 cursor-pointer"
              @click="showMoveModal = true"
            >
              <RefreshCw class="h-3.5 w-3.5" />
              <span>Move</span>
            </button>
          </div>
        </div>

        <!-- 4 KPI Cards (exact Figma) -->
        <div class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <div class="rounded-[18px] bg-[#F2F7FB] p-3.5 sm:p-5">
            <div class="flex items-center justify-between text-[12.5px] text-[#667085]">
              <span>Wallet Balance</span>
              <ChevronRight class="h-4 w-4 text-[#98A2B3]" />
            </div>
            <p class="mt-3 text-[24px] font-bold text-[#101828] tabular-nums">
              {{ formatNgn(selectedWallet.balanceMinor) }}
            </p>
            <p class="mt-1 text-[12px] text-[#98A2B3]">Available in vault</p>
          </div>

          <div class="rounded-[18px] bg-[#F8FAFC] p-5 border border-[#F0F2F5]">
            <div class="flex items-center justify-between text-[12.5px] text-[#667085]">
              <span>Total Allocated</span>
              <ChevronRight class="h-4 w-4 text-[#98A2B3]" />
            </div>
            <p class="mt-3 text-[24px] font-bold text-[#101828] tabular-nums">
              {{ formatNgn(selectedWalletTotalAllocated) }}
            </p>
            <p class="mt-1 text-[12px] text-[#98A2B3]">Cumulative salary split</p>
          </div>

          <div class="rounded-[18px] bg-[#F8FAFC] p-5 border border-[#F0F2F5]">
            <div class="flex items-center justify-between text-[12.5px] text-[#667085]">
              <span>Total Moved back</span>
              <ChevronRight class="h-4 w-4 text-[#98A2B3]" />
            </div>
            <p class="mt-3 text-[24px] font-bold text-[#101828] tabular-nums">
              {{ formatNgn(selectedWalletTotalMoved) }}
            </p>
            <p class="mt-1 text-[12px] text-[#98A2B3]">Transferred to main salary</p>
          </div>

          <div class="rounded-[18px] bg-[#F8FAFC] p-5 border border-[#F0F2F5]">
            <p class="text-[12.5px] font-medium text-[#667085]">Goal Progress Target</p>
            <div class="mt-3 flex items-center justify-between text-[12px]">
              <span class="text-[#667085]">
                Target:
                {{
                  selectedWallet.targetAmountMinor
                    ? formatNgn(selectedWallet.targetAmountMinor)
                    : "No target"
                }}
              </span>
              <span class="font-semibold text-[#101828]">{{ progressPercent(selectedWallet) }}%</span>
            </div>
            <!-- Signature Figma Striped Progress Bar + Silver Knob -->
            <div class="relative mt-2.5 h-[14px] w-full rounded-full bg-[#EAECF0]">
              <div
                class="h-full rounded-full transition-all duration-300"
                :style="{
                  width: `${Math.max(progressPercent(selectedWallet), 6)}%`,
                  backgroundImage:
                    'repeating-linear-gradient(-45deg, #101828 0px, #101828 4px, #2D3748 4px, #2D3748 8px)',
                }"
              />
              <span
                class="absolute top-1/2 h-[22px] w-[22px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#D0D5DD] bg-gradient-to-br from-white via-[#E5E7EB] to-[#9CA3AF] shadow-sm"
                :style="{ left: `${Math.max(progressPercent(selectedWallet), 6)}%` }"
              />
            </div>
          </div>
        </div>

        <!-- Linked Rule Strip -->
        <div
          class="flex flex-wrap items-center justify-between gap-4 rounded-[16px] border border-[#F0F2F5] bg-[#FAFAFB] px-5 py-4"
        >
          <div>
            <p class="text-[12px] text-[#667085]">Linked Rule · Allocation Method &amp; Value</p>
            <p class="mt-0.5 text-[14px] font-semibold text-[#101828]">
              <template v-if="selectedWalletLinkedRule">
                {{ selectedWalletLinkedRule.name }} —
                {{
                  selectedWalletLinkedRule.allocationMethod === "FIXED"
                    ? formatNgn(selectedWalletLinkedRule.allocationValue)
                    : `${(selectedWalletLinkedRule.allocationValue / 100).toFixed(0)}%`
                }}
              </template>
              <template v-else>No split rule linked yet</template>
            </p>
          </div>
          <RouterLink
            to="/splits"
            class="inline-flex h-[38px] items-center gap-2 rounded-[10px] border border-[#BCE3FC] bg-white px-4 text-[13px] font-medium text-[#33A7F5] hover:bg-[#F2F9FE]"
          >
            <RefreshCw class="h-3.5 w-3.5" />
            <span>Reconfigure Rule</span>
          </RouterLink>
        </div>

        <!-- Wallet Transaction History -->
        <div class="rounded-[20px] border border-[#F0F2F5] bg-white p-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h3 class="text-[15.5px] font-semibold text-[#101828]">Wallet Transaction History</h3>
            <div class="inline-flex rounded-[10px] bg-[#F5F6F8] p-1 text-[12.5px]">
              <button
                v-for="f in [
                  { id: 'ALL', label: 'All' },
                  { id: 'ALLOCATED', label: 'Allocated' },
                  { id: 'MOVED', label: 'Moved' },
                ] as const"
                :key="f.id"
                type="button"
                :class="[
                  'rounded-[8px] px-3 py-1 font-medium cursor-pointer',
                  walletDetailFilter === f.id
                    ? 'bg-white text-[#101828] shadow-xs'
                    : 'text-[#667085]',
                ]"
                @click="walletDetailFilter = f.id"
              >
                {{ f.label }}
              </button>
            </div>
          </div>

          <div class="mt-4 overflow-x-auto">
            <table class="w-full min-w-[680px] text-left">
              <thead>
                <tr class="border-b border-[#F0F2F5] text-[12px] font-medium text-[#98A2B3]">
                  <th class="pb-3 pr-4">Reference</th>
                  <th class="pb-3 pr-4">Destination</th>
                  <th class="pb-3 pr-4">Category</th>
                  <th class="pb-3 pr-4">Date</th>
                  <th class="pb-3 pr-4">Status</th>
                  <th class="pb-3 pr-4">Amount</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#F5F6F8] text-[13.5px]">
                <tr v-if="selectedWalletTransactions.length === 0">
                  <td colspan="6" class="py-10 text-center text-[13px] text-[#98A2B3]">
                    No transactions recorded for this wallet yet.
                  </td>
                </tr>
                <tr
                  v-for="tx in selectedWalletTransactions"
                  :key="tx.id"
                  class="hover:bg-[#FAFBFD] cursor-pointer"
                  @click="selectedTx = tx"
                >
                  <td class="py-3.5 pr-4 font-mono text-[12.5px] text-[#475467]">
                    {{ tx.reference }}
                  </td>
                  <td class="py-3.5 pr-4 font-medium text-[#101828]">
                    {{ tx.destinationLabel || tx.description }}
                  </td>
                  <td class="py-3.5 pr-4">
                    <span
                      class="rounded-[6px] border border-[#EAECF0] bg-[#FAFAFB] px-2.5 py-1 text-[12px] text-[#475467]"
                    >
                      {{ categoryDisplay(selectedWallet.category) }}
                    </span>
                  </td>
                  <td class="py-3.5 pr-4 text-[13px] text-[#475467]">
                    {{ formatTableDate(tx.createdAt) }}
                  </td>
                  <td class="py-3.5 pr-4">
                    <span class="rounded-[6px] bg-[#ECFDF3] px-2.5 py-1 text-[12px] font-medium text-[#16A34A]">
                      Success
                    </span>
                  </td>
                  <td
                    :class="[
                      'py-3.5 pr-4 font-semibold tabular-nums',
                      tx.type === 'WALLET_ALLOCATION' ? 'text-[#16A34A]' : 'text-[#33A7F5]',
                    ]"
                  >
                    {{ tx.type === "WALLET_ALLOCATION" ? "" : "-" }}{{ formatNgn(tx.amountMinor) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- ==================== VIEW B: BENEFICIARY DETAIL (exact Figma) ==================== -->
      <section
        v-else-if="selectedBeneficiary"
        class="space-y-5 rounded-[24px] border border-[#F0F2F5] bg-white p-6"
      >
        <button
          type="button"
          class="inline-flex items-center gap-2 text-[17px] font-semibold text-[#101828] hover:text-[#33A7F5] cursor-pointer"
          @click="selectedBeneficiaryId = null"
        >
          <ArrowLeft class="h-4 w-4" />
          <span>{{ selectedBeneficiary.name }}</span>
        </button>

        <div class="grid grid-cols-1 gap-6 lg:grid-cols-[340px_1fr]">
          <!-- Left Column -->
          <div class="space-y-4">
            <div class="rounded-[18px] bg-[#F2F7FB] p-5">
              <div class="flex items-center justify-between text-[12.5px] text-[#667085]">
                <span>Total Allocated</span>
                <ChevronRight class="h-4 w-4 text-[#98A2B3]" />
              </div>
              <p class="mt-2 text-[26px] font-bold text-[#101828] tabular-nums">
                {{ formatNgn(selectedBeneficiaryTotalAllocated) }}
              </p>
              <p class="mt-1 text-[12px] text-[#98A2B3]">Cumulative salary split</p>
            </div>

            <div class="rounded-[18px] border border-[#F0F2F5] bg-white p-5 space-y-3">
              <p class="text-[14px] font-semibold text-[#101828]">Linked Rule</p>
              <div>
                <p class="text-[12px] text-[#667085]">Allocation Method &amp; Value</p>
                <p class="mt-0.5 text-[15px] font-semibold text-[#101828]">
                  <template v-if="selectedBeneficiaryLinkedRule">
                    {{
                      selectedBeneficiaryLinkedRule.allocationMethod === "FIXED"
                        ? formatNgn(selectedBeneficiaryLinkedRule.allocationValue)
                        : `${(selectedBeneficiaryLinkedRule.allocationValue / 100).toFixed(0)}%`
                    }}
                  </template>
                  <template v-else>Not configured</template>
                </p>
              </div>
              <RouterLink
                to="/splits"
                class="inline-flex h-[40px] w-full items-center justify-center gap-2 rounded-[10px] border border-[#BCE3FC] bg-white text-[13px] font-medium text-[#33A7F5] hover:bg-[#F2F9FE]"
              >
                <RefreshCw class="h-3.5 w-3.5" />
                <span>Reconfigure Rule</span>
              </RouterLink>
            </div>

            <div class="rounded-[18px] border border-[#F0F2F5] bg-white p-5 space-y-3.5">
              <div class="flex items-start justify-between">
                <div>
                  <p class="text-[12px] text-[#98A2B3]">Account Number</p>
                  <p class="mt-0.5 text-[22px] font-semibold text-[#101828] tabular-nums">
                    {{ selectedBeneficiary.accountNumberMasked }}
                  </p>
                </div>
                <button
                  type="button"
                  class="rounded-lg p-1.5 text-[#101828] hover:bg-[#F5F6F8] cursor-pointer"
                  @click="copyText(selectedBeneficiary.accountNumberMasked)"
                >
                  <Check v-if="copiedAccount" class="h-4 w-4 text-[#16A34A]" />
                  <Copy v-else class="h-4 w-4" />
                </button>
              </div>
              <div>
                <p class="text-[12px] text-[#98A2B3]">Account Name</p>
                <p class="mt-0.5 text-[14px] font-semibold text-[#101828]">
                  {{ selectedBeneficiary.accountName }}
                </p>
              </div>
              <div>
                <p class="text-[12px] text-[#98A2B3]">Bank Name</p>
                <p class="mt-0.5 text-[14px] font-semibold text-[#101828]">
                  {{ selectedBeneficiary.bankName }}
                </p>
              </div>
              <div>
                <p class="text-[12px] text-[#98A2B3]">Category</p>
                <p class="mt-0.5 text-[14px] font-semibold text-[#101828]">
                  {{ categoryDisplay(selectedBeneficiary.category) }}
                </p>
              </div>
            </div>
          </div>

          <!-- Right Column: Transfer History -->
          <div class="rounded-[20px] border border-[#F0F2F5] bg-white p-5">
            <h3 class="text-[15.5px] font-semibold text-[#101828]">Transfer History</h3>
            <div class="mt-4 overflow-x-auto">
              <table class="w-full min-w-[540px] text-left">
                <thead>
                  <tr class="border-b border-[#F0F2F5] text-[12px] font-medium text-[#98A2B3]">
                    <th class="pb-3 pr-4">Reference</th>
                    <th class="pb-3 pr-4">Date</th>
                    <th class="pb-3 pr-4">Status</th>
                    <th class="pb-3 pr-4">Amount</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#F5F6F8] text-[13.5px]">
                  <tr v-if="selectedBeneficiaryTransactions.length === 0">
                    <td colspan="4" class="py-10 text-center text-[13px] text-[#98A2B3]">
                      No transfers to this beneficiary yet.
                    </td>
                  </tr>
                  <tr
                    v-for="tx in selectedBeneficiaryTransactions"
                    :key="tx.id"
                    class="hover:bg-[#FAFBFD] cursor-pointer"
                    @click="selectedTx = tx"
                  >
                    <td class="py-3.5 pr-4 font-mono text-[12.5px] text-[#475467]">
                      {{ tx.reference }}
                    </td>
                    <td class="py-3.5 pr-4 text-[13px] text-[#475467]">
                      {{ formatTableDate(tx.createdAt) }}
                    </td>
                    <td class="py-3.5 pr-4">
                      <span
                        class="rounded-[6px] bg-[#ECFDF3] px-2.5 py-1 text-[12px] font-medium text-[#16A34A]"
                      >
                        {{ tx.status === "SUCCESS" ? "Success" : tx.status }}
                      </span>
                    </td>
                    <td class="py-3.5 pr-4 font-semibold text-[#EF4444] tabular-nums">
                      -{{ formatNgn(tx.amountMinor) }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      <!-- ==================== VIEW C: MAIN DESTINATIONS TABS (exact Figma) ==================== -->
      <section v-else class="space-y-6 rounded-[24px] border border-[#F0F2F5] bg-white p-6">
        <!-- Toolbar: Segmented Tabs + Primary Blue Action -->
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div class="inline-flex rounded-[12px] bg-[#F5F6F8] p-1 text-[13.5px]">
            <button
              type="button"
              :class="[
                'rounded-[10px] px-4 py-1.5 font-medium transition-colors cursor-pointer',
                activeTab === 'WALLET'
                  ? 'bg-white text-[#101828] shadow-[0_1px_2px_rgba(16,24,40,0.08)]'
                  : 'text-[#667085] hover:text-[#101828]',
              ]"
              @click="activeTab = 'WALLET'"
            >
              Wallet
            </button>
            <button
              type="button"
              :class="[
                'rounded-[10px] px-4 py-1.5 font-medium transition-colors cursor-pointer',
                activeTab === 'BENEFICIARY'
                  ? 'bg-white text-[#101828] shadow-[0_1px_2px_rgba(16,24,40,0.08)]'
                  : 'text-[#667085] hover:text-[#101828]',
              ]"
              @click="activeTab = 'BENEFICIARY'"
            >
              Beneficiary
            </button>
          </div>

          <button
            v-if="activeTab === 'WALLET'"
            type="button"
            class="inline-flex h-[42px] items-center gap-2 rounded-[10px] bg-[#33A7F5] px-4 text-[13.5px] font-medium text-white shadow-[0_2px_8px_rgba(51,167,245,0.28)] hover:bg-[#2986C4] transition-colors cursor-pointer"
            @click="showWalletModal = true"
          >
            <Plus class="h-4 w-4" :stroke-width="2.2" />
            <span>Create Wallet</span>
          </button>

          <button
            v-else
            type="button"
            class="inline-flex h-[42px] items-center gap-2 rounded-[10px] bg-[#33A7F5] px-4 text-[13.5px] font-medium text-white shadow-[0_2px_8px_rgba(51,167,245,0.28)] hover:bg-[#2986C4] transition-colors cursor-pointer"
            @click="showBeneficiaryModal = true"
          >
            <Plus class="h-4 w-4" :stroke-width="2.2" />
            <span>Add beneficiary</span>
          </button>
        </div>

        <!-- TAB 1: WALLETS -->
        <template v-if="activeTab === 'WALLET'">
          <!-- Wallet Cards Grid (exact Figma pastel gradient cards + striped progress bar) -->
          <div
            v-if="wallets.length === 0"
            class="rounded-[20px] border border-dashed border-[#D0D5DD] bg-[#FAFAFB] p-10 text-center"
          >
            <p class="text-[14px] font-semibold text-[#101828]">No savings wallets yet</p>
            <p class="mt-1 text-[13px] text-[#667085]">
              Create your first wallet to start partitioning your monthly salary automatically.
            </p>
            <button
              type="button"
              class="mt-4 inline-flex h-[40px] items-center gap-2 rounded-[10px] bg-[#33A7F5] px-4 text-[13px] font-medium text-white hover:bg-[#2986C4] cursor-pointer"
              @click="showWalletModal = true"
            >
              <Plus class="h-4 w-4" />
              <span>Create Wallet</span>
            </button>
          </div>

          <div v-else class="space-y-3">
            <div v-if="wallets.length > 3" class="flex items-center justify-between">
              <p class="text-[12px] text-[#667085]">
                Showing 3 per view · {{ wallets.length }} wallets total
              </p>
              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Scroll wallets left"
                  class="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#EAECF0] bg-white text-[#475467] hover:bg-[#F9FAFB] cursor-pointer"
                  @click="scrollWalletCarousel(-1)"
                >
                  <ChevronLeft class="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Scroll wallets right"
                  class="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#EAECF0] bg-white text-[#475467] hover:bg-[#F9FAFB] cursor-pointer"
                  @click="scrollWalletCarousel(1)"
                >
                  <ChevronRight class="h-4 w-4" />
                </button>
              </div>
            </div>

            <div
              ref="walletCarouselRef"
              class="flex gap-5 overflow-x-auto scroll-smooth snap-x snap-mandatory pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              <div
                v-for="(w, idx) in wallets"
                :key="w.id"
                :class="[
                  'flex w-full shrink-0 snap-start flex-col justify-between rounded-[20px] border border-[#F0F2F5] bg-gradient-to-b p-5 transition-shadow hover:shadow-[0_8px_24px_rgba(16,24,40,0.06)] md:w-[calc((100%-20px)/2)] lg:w-[calc((100%-40px)/3)]',
                  walletTheme(idx).gradient,
                ]"
              >
              <!-- Card Top: Colored Icon + Title/Category + Balance -->
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                  <span
                    :class="[
                      'flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[12px] text-white shadow-xs',
                      walletTheme(idx).iconBg,
                    ]"
                  >
                    <component :is="walletTheme(idx).icon" class="h-5 w-5" :stroke-width="2" />
                  </span>
                  <div class="min-w-0">
                    <h3 class="truncate text-[15px] font-semibold text-[#101828]">{{ w.name }}</h3>
                    <p class="text-[12px] text-[#667085]">{{ categoryDisplay(w.category) }}</p>
                  </div>
                </div>
                <p class="shrink-0 text-[20px] font-bold text-[#101828] tabular-nums">
                  {{ formatNgn(w.balanceMinor) }}
                </p>
              </div>

              <!-- Target & Striped Bar -->
              <div class="mt-6">
                <div class="flex items-center justify-between text-[12px]">
                  <span class="text-[#667085]">
                    Target:
                    {{ w.targetAmountMinor ? formatNgn(w.targetAmountMinor) : "No target" }}
                  </span>
                  <span class="font-semibold text-[#101828]">{{ progressPercent(w) }}%</span>
                </div>
                <div class="relative mt-2.5 h-[14px] w-full rounded-full bg-[#EAECF0]">
                  <div
                    class="h-full rounded-full transition-all duration-300"
                    :style="{
                      width: `${Math.max(progressPercent(w), 6)}%`,
                      backgroundImage:
                        'repeating-linear-gradient(-45deg, #101828 0px, #101828 4px, #2D3748 4px, #2D3748 8px)',
                    }"
                  />
                  <span
                    class="absolute top-1/2 h-[22px] w-[22px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#D0D5DD] bg-gradient-to-br from-white via-[#E5E7EB] to-[#9CA3AF] shadow-sm"
                    :style="{ left: `${Math.max(progressPercent(w), 6)}%` }"
                  />
                </div>
              </div>

              <!-- Footer Divider -->
              <div
                class="mt-6 flex items-center justify-between border-t border-[#F0F2F5] pt-3.5 text-[12.5px]"
              >
                <span class="text-[#98A2B3]">Created: {{ formatShortDate(w.createdAt) }}</span>
                <button
                  type="button"
                  class="inline-flex items-center gap-1 font-semibold text-[#101828] hover:text-[#33A7F5] cursor-pointer"
                  @click="openWalletDetail(w)"
                >
                  <span>View wallet</span>
                  <ArrowRight class="h-3.5 w-3.5" />
                </button>
              </div>
              </div>
            </div>
          </div>

          <!-- All Wallet Activity Table (exact Figma) -->
          <div class="rounded-[20px] border border-[#F0F2F5] bg-white p-5">
            <div class="flex flex-wrap items-center justify-between gap-4">
              <h2 class="text-[15.5px] font-semibold text-[#101828]">All Wallet Activity</h2>

              <div class="flex flex-wrap items-center gap-3">
                <div class="relative w-full sm:w-[210px]">
                  <Search
                    class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#98A2B3]"
                  />
                  <input
                    v-model="walletActivitySearch"
                    type="text"
                    placeholder="Search"
                    class="h-[36px] w-full rounded-[10px] border border-[#EAECF0] bg-[#FAFAFB] pl-9 pr-3 text-[13px] text-[#101828] placeholder-[#98A2B3] focus:border-[#33A7F5] focus:bg-white focus:outline-none"
                  />
                </div>

                <div class="inline-flex rounded-[10px] bg-[#F5F6F8] p-1 text-[12.5px]">
                  <button
                    v-for="tab in [
                      { id: 'ALL', label: 'All' },
                      { id: 'IN', label: 'Money in' },
                      { id: 'OUT', label: 'Money out' },
                    ] as const"
                    :key="tab.id"
                    type="button"
                    :class="[
                      'rounded-[8px] px-3 py-1 font-medium cursor-pointer',
                      walletActivityFilter === tab.id
                        ? 'bg-white text-[#101828] shadow-xs'
                        : 'text-[#667085]',
                    ]"
                    @click="walletActivityFilter = tab.id"
                  >
                    {{ tab.label }}
                  </button>
                </div>
              </div>
            </div>

            <div class="mt-4 overflow-x-auto">
              <table class="w-full min-w-[740px] text-left">
                <thead>
                  <tr class="border-b border-[#F0F2F5] text-[12px] font-medium text-[#98A2B3]">
                    <th class="pb-3 pr-4">Reference</th>
                    <th class="pb-3 pr-4">Destination</th>
                    <th class="pb-3 pr-4">Category</th>
                    <th class="pb-3 pr-4">Date</th>
                    <th class="pb-3 pr-4">Status</th>
                    <th class="pb-3 pr-4">Amount</th>
                    <th class="pb-3 w-8"></th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#F5F6F8] text-[13.5px]">
                  <tr v-if="paginatedWalletActivity.length === 0">
                    <td colspan="7" class="py-10 text-center text-[13px] text-[#98A2B3]">
                      No wallet activity yet.
                    </td>
                  </tr>
                  <tr
                    v-for="tx in paginatedWalletActivity"
                    :key="tx.id"
                    class="group hover:bg-[#FAFBFD] cursor-pointer"
                    @click="selectedTx = tx"
                  >
                    <td class="py-3.5 pr-4 font-mono text-[12.5px] text-[#475467]">
                      {{ tx.reference }}
                    </td>
                    <td class="py-3.5 pr-4">
                      <div class="flex items-center gap-2.5">
                        <span
                          :class="[
                            'flex h-7 w-7 shrink-0 items-center justify-center rounded-full',
                            tx.type === 'SALARY_IN'
                              ? 'bg-[#ECFDF3] text-[#16A34A]'
                              : 'bg-[#EBF6FE] text-[#33A7F5]',
                          ]"
                        >
                          <ArrowDownLeft v-if="tx.type === 'SALARY_IN'" class="h-3.5 w-3.5" />
                          <WalletIcon v-else class="h-3.5 w-3.5" />
                        </span>
                        <span class="font-medium text-[#101828]">
                          {{ tx.destinationLabel || tx.description }}
                        </span>
                      </div>
                    </td>
                    <td class="py-3.5 pr-4">
                      <span
                        class="rounded-[6px] border border-[#EAECF0] bg-[#FAFAFB] px-2.5 py-1 text-[12px] text-[#475467]"
                      >
                        {{ tx.type === "SALARY_IN" ? "Salary" : "Savings" }}
                      </span>
                    </td>
                    <td class="py-3.5 pr-4 text-[13px] text-[#475467] whitespace-nowrap">
                      {{ formatTableDate(tx.createdAt) }}
                    </td>
                    <td class="py-3.5 pr-4">
                      <span
                        class="rounded-[6px] bg-[#ECFDF3] px-2.5 py-1 text-[12px] font-medium text-[#16A34A]"
                      >
                        {{ tx.status === "SUCCESS" ? "Success" : tx.status }}
                      </span>
                    </td>
                    <td
                      :class="[
                        'py-3.5 pr-4 font-semibold tabular-nums whitespace-nowrap',
                        tx.type === 'SALARY_IN' ? 'text-[#16A34A]' : 'text-[#33A7F5]',
                      ]"
                    >
                      {{ tx.type === "SALARY_IN" ? "" : "-" }}{{ formatNgn(tx.amountMinor) }}
                    </td>
                    <td class="py-3.5 text-right text-[#98A2B3] group-hover:text-[#101828]">
                      <ChevronRight class="inline-block h-4 w-4" />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- Pagination Footer -->
            <div
              class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F0F2F5] pt-4 text-[12.5px] text-[#667085]"
            >
              <span>
                Showing {{ paginatedWalletActivity.length }} of
                {{ walletActivityRows.length }} activity entries
              </span>
              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  :disabled="walletPage <= 1"
                  class="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-[#F5F6F8] disabled:opacity-35 cursor-pointer"
                  @click="walletPage--"
                >
                  <ChevronLeft class="h-4 w-4" />
                </button>
                <button
                  v-for="p in walletTotalPages"
                  :key="p"
                  type="button"
                  :class="[
                    'inline-flex h-8 w-8 items-center justify-center rounded-full text-[12.5px] font-medium cursor-pointer',
                    walletPage === p ? 'bg-[#101828] text-white' : 'text-[#667085] hover:bg-[#F5F6F8]',
                  ]"
                  @click="walletPage = p"
                >
                  {{ p }}
                </button>
                <button
                  type="button"
                  :disabled="walletPage >= walletTotalPages"
                  class="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-[#F5F6F8] disabled:opacity-35 cursor-pointer"
                  @click="walletPage++"
                >
                  <ChevronRight class="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </template>

        <!-- TAB 2: BENEFICIARIES (exact Figma) -->
        <div v-else class="rounded-[20px] border border-[#F0F2F5] bg-white p-5">
          <div class="flex flex-wrap items-center justify-between gap-4">
            <h2 class="text-[15.5px] font-semibold text-[#101828]">All Beneficiary</h2>

            <div class="flex flex-wrap items-center gap-3">
              <div class="relative w-full sm:w-[210px]">
                <Search
                  class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#98A2B3]"
                />
                <input
                  v-model="benSearch"
                  type="text"
                  placeholder="Search"
                  class="h-[36px] w-full rounded-[10px] border border-[#EAECF0] bg-[#FAFAFB] pl-9 pr-3 text-[13px] text-[#101828] placeholder-[#98A2B3] focus:border-[#33A7F5] focus:bg-white focus:outline-none"
                />
              </div>

              <div class="inline-flex rounded-[10px] bg-[#F5F6F8] p-1 text-[12.5px]">
                <button
                  v-for="f in [
                    { id: 'ALL', label: 'All' },
                    { id: 'ACTIVE', label: 'Active' },
                    { id: 'PAUSED', label: 'Paused' },
                  ] as const"
                  :key="f.id"
                  type="button"
                  :class="[
                    'rounded-[8px] px-3 py-1 font-medium cursor-pointer',
                    benStatusFilter === f.id
                      ? 'bg-white text-[#101828] shadow-xs'
                      : 'text-[#667085]',
                  ]"
                  @click="benStatusFilter = f.id"
                >
                  {{ f.label }}
                </button>
              </div>
            </div>
          </div>

          <div class="mt-4 overflow-x-auto">
            <table class="w-full min-w-[740px] text-left">
              <thead>
                <tr class="border-b border-[#F0F2F5] text-[12px] font-medium text-[#98A2B3]">
                  <th class="pb-3 pr-4">Recipient Name</th>
                  <th class="pb-3 pr-4">Bank Name</th>
                  <th class="pb-3 pr-4">Account Number</th>
                  <th class="pb-3 pr-4">Category</th>
                  <th class="pb-3 pr-4">Next split</th>
                  <th class="pb-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#F5F6F8] text-[13.5px]">
                <tr v-if="filteredBeneficiaries.length === 0">
                  <td colspan="6" class="py-12 text-center text-[13px] text-[#98A2B3]">
                    No beneficiaries saved yet. Click <strong>+ Add beneficiary</strong> to add one.
                  </td>
                </tr>
                <tr
                  v-for="b in filteredBeneficiaries"
                  :key="b.id"
                  class="hover:bg-[#FAFBFD] transition-colors"
                >
                  <td class="py-4 pr-4 font-medium text-[#101828]">{{ b.name }}</td>
                  <td class="py-4 pr-4 text-[#475467]">{{ b.bankName }}</td>
                  <td class="py-4 pr-4 font-mono text-[13px] text-[#475467]">
                    {{ b.accountNumberMasked }}
                  </td>
                  <td class="py-4 pr-4">
                    <span
                      class="rounded-[6px] border border-[#EAECF0] bg-[#FAFAFB] px-2.5 py-1 text-[12px] text-[#475467]"
                    >
                      {{ categoryDisplay(b.category) }}
                    </span>
                  </td>
                  <td class="py-4 pr-4 font-medium text-[#101828]">Monthly payday</td>
                  <td class="py-4 text-right">
                    <div class="inline-flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="View beneficiary"
                        class="rounded-lg p-1.5 text-[#475467] hover:bg-[#F5F6F8] hover:text-[#101828] cursor-pointer"
                        @click="openBeneficiaryDetail(b)"
                      >
                        <Eye class="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Edit beneficiary"
                        class="rounded-lg p-1.5 text-[#475467] hover:bg-[#F5F6F8] hover:text-[#101828] cursor-pointer"
                        @click="openEditBeneficiaryModal(b)"
                      >
                        <Pencil class="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Delete beneficiary"
                        :disabled="
                          deleteBeneficiaryMutation.isPending.value &&
                          deleteBeneficiaryMutation.variables.value === b.id
                        "
                        class="inline-flex items-center gap-1 rounded-lg p-1.5 text-[#EF4444] hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-70 cursor-pointer"
                        @click="deleteBeneficiaryMutation.mutate(b.id)"
                      >
                        <Loader2
                          v-if="
                            deleteBeneficiaryMutation.isPending.value &&
                            deleteBeneficiaryMutation.variables.value === b.id
                          "
                          class="h-4 w-4 animate-spin"
                        />
                        <Trash2 v-else class="h-4 w-4" />
                        <span
                          v-if="
                            deleteBeneficiaryMutation.isPending.value &&
                            deleteBeneficiaryMutation.variables.value === b.id
                          "
                          class="text-[11.5px] font-medium"
                        >
                          Deleting...
                        </span>
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="mt-4 border-t border-[#F0F2F5] pt-3.5 text-[12.5px] text-[#667085]">
            Showing {{ filteredBeneficiaries.length }} of {{ beneficiaries.length }} entries
          </div>
        </div>
      </section>
    </div>

    <!-- ==================== MODAL 1: CREATE NEW WALLET (exact Figma) ==================== -->
    <div
      v-if="showWalletModal"
      class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/45 p-4 backdrop-blur-[6px]"
      @click.self="showWalletModal = false"
    >
      <div class="flex max-h-[90dvh] w-full max-w-[540px] flex-col overflow-hidden rounded-[24px] bg-white shadow-[0_24px_56px_rgba(16,24,40,0.2)]">
        <div class="relative shrink-0 bg-gradient-to-b from-[#F4F9FE] to-white px-6 py-4 text-center sm:py-5">
          <h3 class="text-[18px] font-semibold text-[#101828]">Create New Wallet</h3>
          <button
            type="button"
            aria-label="Close modal"
            class="absolute right-5 top-5 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#667085] hover:bg-white cursor-pointer"
            @click="showWalletModal = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <form class="flex-1 space-y-4 overflow-y-auto px-6 pb-6 pt-2" @submit.prevent="createWalletMutation.mutate()">
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">
                Wallet Name *
              </label>
              <input
                v-model="walletName"
                type="text"
                required
                placeholder="e.g Children school fees"
                class="h-[44px] w-full rounded-[12px] border border-[#E4E7EC] px-3.5 text-[13.5px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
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
                v-model="walletTargetNaira"
                type="text"
                inputmode="numeric"
                :disabled="noTargetAmount"
                placeholder="e.g 1,500,000"
                class="h-[44px] w-full rounded-[12px] border border-[#E4E7EC] px-3.5 text-[13.5px] text-[#101828] disabled:bg-[#F2F4F7] focus:border-[#33A7F5] focus:outline-none"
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
              <div class="relative flex h-[44px] items-center rounded-[12px] border border-[#E4E7EC] px-3">
                <span
                  :class="[
                    'mr-2 h-4 w-4 shrink-0 rounded-full',
                    ACCENT_THEMES.find((t) => t.key === walletAccent)?.dot,
                  ]"
                />
                <select
                  v-model="walletAccent"
                  class="h-full w-full appearance-none bg-transparent pr-6 text-[13.5px] text-[#101828] focus:outline-none"
                >
                  <option v-for="t in ACCENT_THEMES" :key="t.key" :value="t.key">
                    {{ t.label }}
                  </option>
                </select>
                <ChevronDown
                  class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]"
                />
              </div>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              class="inline-flex h-[46px] items-center justify-center rounded-[12px] border border-[#E4E7EC] bg-white text-[14px] font-medium text-[#344054] hover:bg-[#F9FAFB] cursor-pointer"
              @click="showWalletModal = false"
            >
              Cancel
            </button>
            <button
              type="submit"
              :disabled="createWalletMutation.isPending.value"
              class="inline-flex h-[46px] items-center justify-center gap-2 rounded-[12px] bg-[#33A7F5] text-[14px] font-medium text-white hover:bg-[#2986C4] disabled:opacity-60 cursor-pointer"
            >
              <Loader2 v-if="createWalletMutation.isPending.value" class="h-4 w-4 animate-spin" />
              <span>Create Wallet</span>
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- ==================== MODAL 2: ADD RECIPIENT/BENEFICIARY (exact Figma) ==================== -->
    <div
      v-if="showBeneficiaryModal"
      class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/45 p-4 backdrop-blur-[6px]"
      @click.self="showBeneficiaryModal = false"
    >
      <div class="flex max-h-[90dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-[24px] bg-white shadow-[0_24px_56px_rgba(16,24,40,0.2)]">
        <div class="relative shrink-0 bg-gradient-to-b from-[#F4F9FE] to-white px-6 py-4 text-center sm:py-5">
          <h3 class="text-[18px] font-semibold text-[#101828]">Add Recipient/Beneficiary</h3>
          <button
            type="button"
            aria-label="Close modal"
            class="absolute right-5 top-5 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#667085] hover:bg-white cursor-pointer"
            @click="showBeneficiaryModal = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <form class="flex-1 space-y-4 overflow-y-auto px-6 pb-6 pt-2" @submit.prevent="createBeneficiaryMutation.mutate()">
          <div>
            <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">Bank Name *</label>
            <div class="relative">
              <input
                v-model="bankSearch"
                type="text"
                required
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
                    selectedBankCode === b.code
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

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">
                Account Number (10 Digits)
              </label>
              <input
                v-model="beneficiaryAccountNumber"
                type="text"
                maxlength="10"
                required
                inputmode="numeric"
                placeholder="e.g 1234567898"
                class="h-[44px] w-full rounded-[12px] border border-[#E4E7EC] px-3.5 text-[13.5px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
              />
              <p v-if="resolvingAccount" class="mt-1.5 text-[12px] text-[#667085]">
                Resolving account name...
              </p>
              <p
                v-else-if="resolvedAccountName"
                class="mt-1.5 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#16A34A]"
              >
                <span>{{ resolvedAccountName }}</span>
                <span class="flex h-4 w-4 items-center justify-center rounded-full bg-[#16A34A] text-white">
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
              v-model="beneficiaryNarration"
              type="text"
              placeholder="e.g., payment for rent"
              class="h-[44px] w-full rounded-[12px] border border-[#E4E7EC] px-3.5 text-[13.5px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
            />
          </div>

          <div class="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              class="inline-flex h-[46px] items-center justify-center rounded-[12px] border border-[#E4E7EC] bg-white text-[14px] font-medium text-[#344054] hover:bg-[#F9FAFB] cursor-pointer"
              @click="showBeneficiaryModal = false"
            >
              Cancel
            </button>
            <button
              type="submit"
              :disabled="!resolvedAccountName || createBeneficiaryMutation.isPending.value"
              class="inline-flex h-[46px] items-center justify-center gap-2 rounded-[12px] bg-[#33A7F5] text-[14px] font-medium text-white hover:bg-[#2986C4] disabled:opacity-50 cursor-pointer"
            >
              <Loader2 v-if="createBeneficiaryMutation.isPending.value" class="h-4 w-4 animate-spin" />
              <span>Save Beneficiary</span>
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- ==================== MODAL 3: MOVE FUNDS TO SALARY ==================== -->
    <div
      v-if="showMoveModal && selectedWallet"
      class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/45 p-4 backdrop-blur-[6px]"
      @click.self="showMoveModal = false"
    >
      <div class="max-h-[90dvh] w-full max-w-[440px] overflow-y-auto rounded-[24px] bg-white p-6 shadow-[0_24px_56px_rgba(16,24,40,0.2)]">
        <div class="flex items-center justify-between">
          <h3 class="text-[17px] font-semibold text-[#101828]">Move to Salary Account</h3>
          <button
            type="button"
            class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F5F6F8] cursor-pointer"
            @click="showMoveModal = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>
        <p class="mt-1 text-[13px] text-[#667085]">
          Available in <strong>{{ selectedWallet.name }}</strong>:
          {{ formatNgn(selectedWallet.balanceMinor) }}
        </p>

        <form class="mt-4 space-y-4" @submit.prevent="moveWalletMutation.mutate()">
          <div>
            <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">Amount (₦)</label>
            <input
              v-model="moveAmountNaira"
              type="text"
              required
              inputmode="numeric"
              placeholder="e.g. 50000"
              class="h-[44px] w-full rounded-[12px] border border-[#E4E7EC] px-3.5 text-[14px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
            />
          </div>

          <div class="grid grid-cols-2 gap-3">
            <button
              type="button"
              class="inline-flex h-[44px] items-center justify-center rounded-[12px] border border-[#E4E7EC] text-[14px] font-medium text-[#344054] cursor-pointer"
              @click="showMoveModal = false"
            >
              Cancel
            </button>
            <button
              type="submit"
              :disabled="moveWalletMutation.isPending.value"
              class="inline-flex h-[44px] items-center justify-center gap-2 rounded-[12px] bg-[#33A7F5] text-[14px] font-medium text-white hover:bg-[#2986C4] disabled:opacity-60 cursor-pointer"
            >
              <Loader2 v-if="moveWalletMutation.isPending.value" class="h-4 w-4 animate-spin" />
              <span>Move Funds</span>
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- ==================== MODAL 4: TRANSACTION RECEIPT ==================== -->
    <div
      v-if="selectedTx"
      class="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-[6px]"
      @click.self="selectedTx = null"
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
              @click="selectedTx = null"
            >
              <X class="h-5 w-5" />
            </button>
          </div>
          <div class="bg-[#F7FAFC] p-5">
            <div class="overflow-hidden rounded-[16px] border border-[#F0F2F5] bg-white">
              <div class="border-b border-[#F0F2F5] px-6 py-7 text-center">
                <p class="text-[13px] text-[#667085]">Total Disbursed Amount</p>
                <p class="mt-2 text-[34px] font-bold text-[#101828] tabular-nums">
                  {{ formatNgn(selectedTx.amountMinor) }}
                </p>
                <span
                  class="mt-3 inline-flex rounded-[6px] bg-[#ECFDF3] px-3 py-1 text-[12px] font-medium text-[#16A34A]"
                >
                  {{ selectedTx.status === "SUCCESS" ? "Success" : selectedTx.status }}
                </span>
              </div>
              <div class="space-y-3.5 px-6 py-5 text-[14px]">
                <div class="flex justify-between gap-4">
                  <span class="text-[#667085]">Recipient / Destination</span>
                  <span class="font-semibold text-[#101828]">
                    {{ selectedTx.destinationLabel || selectedTx.description }}
                  </span>
                </div>
                <div class="flex justify-between gap-4">
                  <span class="text-[#667085]">Timestamp</span>
                  <span class="font-semibold text-[#101828]">
                    {{ formatTableDate(selectedTx.createdAt) }}
                  </span>
                </div>
                <div class="flex justify-between gap-4">
                  <span class="text-[#667085]">Settlement Reference</span>
                  <span class="font-mono text-[13px] font-semibold text-[#101828]">
                    Ref: {{ selectedTx.reference }}
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div class="flex justify-end bg-white px-6 py-4">
            <button
              type="button"
              class="inline-flex items-center gap-2 rounded-[10px] px-3 py-2 text-[14px] font-semibold text-[#101828] hover:bg-[#F5F6F8] cursor-pointer"
              @click="activityApi.downloadReceiptPdf(selectedTx.id)"
            >
              <Upload class="h-4 w-4" />
              <span>Export</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- ==================== MODAL 5: EDIT WALLET ==================== -->
    <div
      v-if="showEditWalletModal && selectedWallet"
      class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/45 p-4 backdrop-blur-[6px]"
      @click.self="showEditWalletModal = false"
    >
      <div class="max-h-[90dvh] w-full max-w-[460px] overflow-y-auto rounded-[24px] bg-white p-6 shadow-[0_24px_56px_rgba(16,24,40,0.2)]">
        <div class="flex items-center justify-between">
          <h3 class="text-[17px] font-semibold text-[#101828]">Edit Wallet</h3>
          <button
            type="button"
            class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F5F6F8] cursor-pointer"
            @click="showEditWalletModal = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <form class="mt-4 space-y-4" @submit.prevent="updateWalletMutation.mutate()">
          <div>
            <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">Wallet Name *</label>
            <input
              v-model="editWalletName"
              type="text"
              required
              class="h-[44px] w-full rounded-[12px] border border-[#E4E7EC] px-3.5 text-[13.5px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">Category</label>
            <select
              v-model="editWalletCategory"
              class="h-[44px] w-full rounded-[12px] border border-[#E4E7EC] bg-white px-3.5 text-[13.5px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
            >
              <option v-for="c in WALLET_CATEGORIES" :key="c.value" :value="c.value">
                {{ c.label }}
              </option>
            </select>
          </div>

          <div>
            <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">
              Budget Target Amount (₦, leave blank for no target)
            </label>
            <input
              v-model="editWalletTargetNaira"
              type="text"
              inputmode="numeric"
              placeholder="e.g 1500000"
              class="h-[44px] w-full rounded-[12px] border border-[#E4E7EC] px-3.5 text-[13.5px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
            />
          </div>

          <div class="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              class="inline-flex h-[44px] items-center justify-center rounded-[12px] border border-[#E4E7EC] text-[14px] font-medium text-[#344054] cursor-pointer"
              @click="showEditWalletModal = false"
            >
              Cancel
            </button>
            <button
              type="submit"
              :disabled="updateWalletMutation.isPending.value"
              class="inline-flex h-[44px] items-center justify-center gap-2 rounded-[12px] bg-[#33A7F5] text-[14px] font-medium text-white hover:bg-[#2986C4] disabled:opacity-60 cursor-pointer"
            >
              <Loader2 v-if="updateWalletMutation.isPending.value" class="h-4 w-4 animate-spin" />
              <span>Save Changes</span>
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- ==================== MODAL 6: EDIT BENEFICIARY ==================== -->
    <div
      v-if="editingBeneficiary"
      class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/45 p-4 backdrop-blur-[6px]"
      @click.self="editingBeneficiary = null"
    >
      <div class="max-h-[90dvh] w-full max-w-[460px] overflow-y-auto rounded-[24px] bg-white p-6 shadow-[0_24px_56px_rgba(16,24,40,0.2)]">
        <div class="flex items-center justify-between">
          <h3 class="text-[17px] font-semibold text-[#101828]">Edit Beneficiary</h3>
          <button
            type="button"
            class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F5F6F8] cursor-pointer"
            @click="editingBeneficiary = null"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <form class="mt-4 space-y-4" @submit.prevent="updateBeneficiaryMutation.mutate()">
          <div>
            <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">Recipient Name *</label>
            <input
              v-model="editBenName"
              type="text"
              required
              class="h-[44px] w-full rounded-[12px] border border-[#E4E7EC] px-3.5 text-[13.5px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">Category</label>
            <select
              v-model="editBenCategory"
              class="h-[44px] w-full rounded-[12px] border border-[#E4E7EC] bg-white px-3.5 text-[13.5px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
            >
              <option v-for="c in BENEFICIARY_CATEGORIES" :key="c.value" :value="c.value">
                {{ c.label }}
              </option>
            </select>
          </div>

          <div>
            <label class="mb-1.5 block text-[12.5px] font-medium text-[#344054]">
              Payment Narration (optional)
            </label>
            <input
              v-model="editBenNarration"
              type="text"
              placeholder="e.g. Monthly rent"
              class="h-[44px] w-full rounded-[12px] border border-[#E4E7EC] px-3.5 text-[13.5px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
            />
          </div>

          <div class="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              class="inline-flex h-[44px] items-center justify-center rounded-[12px] border border-[#E4E7EC] text-[14px] font-medium text-[#344054] cursor-pointer"
              @click="editingBeneficiary = null"
            >
              Cancel
            </button>
            <button
              type="submit"
              :disabled="updateBeneficiaryMutation.isPending.value"
              class="inline-flex h-[44px] items-center justify-center gap-2 rounded-[12px] bg-[#33A7F5] text-[14px] font-medium text-white hover:bg-[#2986C4] disabled:opacity-60 cursor-pointer"
            >
              <Loader2 v-if="updateBeneficiaryMutation.isPending.value" class="h-4 w-4 animate-spin" />
              <span>Save Changes</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  </AppShell>
</template>
