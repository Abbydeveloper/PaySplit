<script setup lang="ts">
import { formatMinorUnits } from "@paysplit/shared";
import { useQuery } from "@tanstack/vue-query";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Search,
  Upload,
  Wallet as WalletIcon,
  X,
} from "lucide-vue-next";
import { computed, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import AppShell from "@/components/AppShell.vue";
import { activityApi, type TransactionDto } from "@/lib/activity.api";

const searchText = ref("");
const categoryTab = ref<"ALL" | "WALLET" | "BENEFICIARY">("ALL");
const selectedTxId = ref<string | null>(null);
const currentPage = ref(1);
const pageSize = 10;

const txQuery = useQuery({
  queryKey: computed(() => ["transactions", searchText.value]),
  queryFn: () =>
    activityApi.listTransactions({
      search: searchText.value.trim() || undefined,
      limit: 100,
    }),
});

const detailQuery = useQuery({
  queryKey: computed(() => ["transaction-detail", selectedTxId.value]),
  queryFn: () => activityApi.getTransaction(selectedTxId.value!),
  enabled: computed(() => Boolean(selectedTxId.value)),
});

const filteredTransactions = computed(() => {
  const rows = txQuery.data.value?.transactions ?? [];
  if (categoryTab.value === "ALL") return rows;
  if (categoryTab.value === "WALLET") {
    return rows.filter(
      (r) => r.type === "WALLET_ALLOCATION" || r.type === "WALLET_TO_SALARY"
    );
  }
  return rows.filter((r) => r.type === "BENEFICIARY_TRANSFER");
});

const totalPages = computed(() =>
  Math.max(1, Math.ceil(filteredTransactions.value.length / pageSize))
);

const paginatedTransactions = computed(() => {
  const start = (currentPage.value - 1) * pageSize;
  return filteredTransactions.value.slice(start, start + pageSize);
});

watch([searchText, categoryTab], () => {
  currentPage.value = 1;
});

const selectedDetail = computed(() => detailQuery.data.value?.transaction ?? null);

function formatNgn(minor: string | number) {
  return formatMinorUnits(Number(minor), "NGN");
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

function formatReceiptTimestamp(iso: string) {
  const d = new Date(iso);
  const datePart = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
  const timePart = new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(d);
  return `${datePart} at ${timePart}`;
}

function categoryLabel(tx: TransactionDto): string {
  if (tx.type === "SALARY_IN") return "Salary";
  if (tx.type === "WALLET_ALLOCATION" || tx.type === "WALLET_TO_SALARY") return "Savings";
  if (tx.type === "BENEFICIARY_TRANSFER") return "Beneficiary";
  return tx.type.replace(/_/g, " ");
}

function destinationTypeLabel(type: string): string {
  if (type === "SALARY_IN") return "Salary Account";
  if (type === "WALLET_ALLOCATION" || type === "WALLET_TO_SALARY") return "Wallet";
  if (type === "BENEFICIARY_TRANSFER") return "Beneficiary";
  return type;
}

function statusLabel(status: string): string {
  if (status === "SUCCESS") return "Success";
  if (status === "PENDING") return "Pending";
  if (status === "FAILED") return "Failed";
  return status;
}

function amountDisplay(tx: TransactionDto): string {
  const formatted = formatNgn(tx.amountMinor);
  if (tx.type === "SALARY_IN") return formatted;
  return `-${formatted}`;
}

function amountColorClass(tx: TransactionDto): string {
  if (tx.type === "SALARY_IN") return "text-[#16A34A]";
  if (tx.type === "BENEFICIARY_TRANSFER") return "text-[#EF4444]";
  return "text-[#33A7F5]";
}

function iconBadgeClass(tx: TransactionDto): string {
  if (tx.type === "SALARY_IN") return "bg-[#ECFDF3] text-[#16A34A]";
  if (tx.type === "BENEFICIARY_TRANSFER") return "bg-[#FEF2F2] text-[#EF4444]";
  return "bg-[#EBF6FE] text-[#33A7F5]";
}

function openTx(tx: TransactionDto) {
  selectedTxId.value = tx.id;
}
</script>

<template>
  <AppShell>
    <div class="space-y-6">
      <!-- Page Header (exact Figma) -->
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-[22px] leading-[28px] font-semibold tracking-[-0.015em] text-[#101828]">
            Transactions
          </h1>
          <p class="mt-1 text-[13px] text-[#98A2B3]">
            <RouterLink to="/dashboard" class="text-[#33A7F5] hover:underline">Dashboard</RouterLink>
            <span class="mx-1.5 text-[#D0D5DD]">/</span>
            <span class="text-[#667085]">Transactions</span>
          </p>
        </div>

        <button
          type="button"
          class="inline-flex h-[46px] items-center gap-2 rounded-[12px] bg-[#33A7F5] px-5 text-[13.5px] font-medium text-white shadow-[0_2px_8px_rgba(51,167,245,0.28)] hover:bg-[#2986C4] transition-colors cursor-pointer"
          @click="activityApi.downloadStatementCsv()"
        >
          <Upload class="h-4 w-4" :stroke-width="2" />
          <span>Export Statement CSV</span>
        </button>
      </div>

      <!-- Main Table Card (exact Figma) -->
      <section class="rounded-[24px] border border-[#F0F2F5] bg-white p-6">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <h2 class="text-[16px] font-semibold text-[#101828]">Transactions &amp; Splits History</h2>

          <div class="flex flex-wrap items-center gap-3">
            <!-- Search -->
            <div class="relative w-full sm:w-[220px]">
              <Search
                class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#98A2B3]"
              />
              <input
                v-model="searchText"
                type="text"
                placeholder="Search"
                class="h-[38px] w-full rounded-[10px] border border-[#EAECF0] bg-[#FAFAFB] pl-9 pr-3 text-[13px] text-[#101828] placeholder-[#98A2B3] focus:border-[#33A7F5] focus:bg-white focus:outline-none"
              />
            </div>

            <!-- Segmented Pill Filter: All | Wallet | Beneficiary -->
            <div class="inline-flex rounded-[10px] bg-[#F5F6F8] p-1 text-[12.5px]">
              <button
                v-for="tab in [
                  { id: 'ALL', label: 'All' },
                  { id: 'WALLET', label: 'Wallet' },
                  { id: 'BENEFICIARY', label: 'Beneficiary' },
                ] as const"
                :key="tab.id"
                type="button"
                :class="[
                  'rounded-[8px] px-3.5 py-1.5 font-medium transition-colors cursor-pointer',
                  categoryTab === tab.id
                    ? 'bg-white text-[#101828] shadow-[0_1px_2px_rgba(16,24,40,0.08)]'
                    : 'text-[#667085] hover:text-[#101828]',
                ]"
                @click="categoryTab = tab.id"
              >
                {{ tab.label }}
              </button>
            </div>
          </div>
        </div>

        <!-- Table -->
        <div class="mt-5 overflow-x-auto">
          <table class="w-full min-w-[760px] text-left">
            <thead>
              <tr class="border-b border-[#F0F2F5] text-[12px] font-medium text-[#98A2B3]">
                <th class="pb-3.5 pr-4 font-medium">Reference</th>
                <th class="pb-3.5 pr-4 font-medium">Destination</th>
                <th class="pb-3.5 pr-4 font-medium">Category</th>
                <th class="pb-3.5 pr-4 font-medium">Date</th>
                <th class="pb-3.5 pr-4 font-medium">Status</th>
                <th class="pb-3.5 pr-4 font-medium">Amount</th>
                <th class="pb-3.5 w-8"></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#F5F6F8] text-[13.5px]">
              <tr v-if="txQuery.isLoading.value">
                <td colspan="7" class="py-12 text-center text-[13px] text-[#98A2B3]">
                  Loading transactions...
                </td>
              </tr>
              <tr v-else-if="paginatedTransactions.length === 0">
                <td colspan="7" class="py-12 text-center text-[13px] text-[#98A2B3]">
                  No transactions match your filter yet.
                </td>
              </tr>
              <tr
                v-for="tx in paginatedTransactions"
                :key="tx.id"
                class="group hover:bg-[#FAFBFD] transition-colors cursor-pointer"
                @click="openTx(tx)"
              >
                <td class="py-4 pr-4 font-mono text-[12.5px] text-[#475467]">
                  {{ tx.reference }}
                </td>
                <td class="py-4 pr-4">
                  <div class="flex items-center gap-2.5">
                    <span
                      :class="[
                        'flex h-7 w-7 shrink-0 items-center justify-center rounded-full',
                        iconBadgeClass(tx),
                      ]"
                    >
                      <ArrowDownLeft v-if="tx.type === 'SALARY_IN'" class="h-3.5 w-3.5" />
                      <ArrowUpRight
                        v-else-if="tx.type === 'BENEFICIARY_TRANSFER'"
                        class="h-3.5 w-3.5"
                      />
                      <WalletIcon v-else class="h-3.5 w-3.5" />
                    </span>
                    <span class="font-medium text-[#101828]">
                      {{ tx.destinationLabel || tx.description }}
                    </span>
                  </div>
                </td>
                <td class="py-4 pr-4">
                  <span
                    class="inline-flex rounded-[6px] border border-[#EAECF0] bg-[#FAFAFB] px-2.5 py-1 text-[12px] text-[#475467]"
                  >
                    {{ categoryLabel(tx) }}
                  </span>
                </td>
                <td class="py-4 pr-4 text-[13px] text-[#475467] whitespace-nowrap">
                  {{ formatTableDate(tx.createdAt) }}
                </td>
                <td class="py-4 pr-4">
                  <span
                    :class="[
                      'inline-flex rounded-[6px] px-2.5 py-1 text-[12px] font-medium',
                      tx.status === 'SUCCESS'
                        ? 'bg-[#ECFDF3] text-[#16A34A]'
                        : tx.status === 'PENDING'
                          ? 'bg-[#FEF9E7] text-[#B45309]'
                          : 'bg-[#FEF2F2] text-[#DC2626]',
                    ]"
                  >
                    {{ statusLabel(tx.status) }}
                  </span>
                </td>
                <td
                  :class="[
                    'py-4 pr-4 font-semibold tabular-nums whitespace-nowrap',
                    amountColorClass(tx),
                  ]"
                >
                  {{ amountDisplay(tx) }}
                </td>
                <td class="py-4 text-right text-[#98A2B3] group-hover:text-[#101828]">
                  <ChevronRight class="inline-block h-4 w-4" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Pagination Footer (exact Figma) -->
        <div
          class="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#F0F2F5] pt-4 text-[12.5px] text-[#667085]"
        >
          <span>
            Showing {{ paginatedTransactions.length }} of
            {{ filteredTransactions.length }} activity entries
          </span>

          <div class="flex items-center gap-1.5">
            <button
              type="button"
              :disabled="currentPage <= 1"
              class="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#667085] hover:bg-[#F5F6F8] disabled:opacity-35 cursor-pointer"
              @click="currentPage--"
            >
              <ChevronLeft class="h-4 w-4" />
            </button>

            <button
              v-for="page in totalPages"
              :key="page"
              type="button"
              :class="[
                'inline-flex h-8 w-8 items-center justify-center rounded-full text-[12.5px] font-medium transition-colors cursor-pointer',
                currentPage === page
                  ? 'bg-[#101828] text-white'
                  : 'text-[#667085] hover:bg-[#F5F6F8]',
              ]"
              @click="currentPage = page"
            >
              {{ page }}
            </button>

            <button
              type="button"
              :disabled="currentPage >= totalPages"
              class="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#667085] hover:bg-[#F5F6F8] disabled:opacity-35 cursor-pointer"
              @click="currentPage++"
            >
              <ChevronRight class="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
    </div>

    <!-- Top-Right Anchored Transaction Details / Receipt Modal (exact Figma 480 × 567) -->
    <div
      v-if="selectedTxId"
      class="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-[6px]"
      @click.self="selectedTxId = null"
    >
      <div class="mx-auto flex max-w-[1280px] justify-end px-4 py-6 sm:px-6 lg:px-8">
        <div
          class="flex max-h-[90dvh] w-full max-w-[480px] flex-col overflow-hidden rounded-[20px] bg-white shadow-[0_24px_56px_rgba(16,24,40,0.18)]"
        >
          <!-- Modal Header -->
          <div class="flex shrink-0 items-center justify-between border-b border-[#F0F2F5] px-6 py-4 sm:py-5">
            <h3 class="text-[18px] font-medium text-[#101828]">Transaction Details</h3>
            <button
              type="button"
              aria-label="Close transaction details"
              class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F5F6F8] hover:text-[#101828] cursor-pointer"
              @click="selectedTxId = null"
            >
              <X class="h-5 w-5" />
            </button>
          </div>

          <!-- Tinted Body Surface -->
          <div class="flex-1 overflow-y-auto bg-[#F7FAFC] p-5">
            <div
              v-if="detailQuery.isLoading.value"
              class="rounded-[16px] bg-white py-14 text-center text-[13px] text-[#98A2B3]"
            >
              Loading receipt...
            </div>

            <div
              v-else-if="selectedDetail"
              class="overflow-hidden rounded-[16px] border border-[#F0F2F5] bg-white"
            >
              <!-- Amount Header -->
              <div class="border-b border-[#F0F2F5] px-6 py-8 text-center">
                <p class="text-[13px] text-[#667085]">Total Disbursed Amount</p>
                <p
                  class="mt-2 text-[36px] leading-[42px] font-bold tracking-tight text-[#101828] tabular-nums"
                >
                  {{ formatNgn(selectedDetail.amountMinor) }}
                </p>
                <span
                  :class="[
                    'mt-3 inline-flex rounded-[6px] px-3 py-1 text-[12px] font-medium',
                    selectedDetail.status === 'SUCCESS'
                      ? 'bg-[#ECFDF3] text-[#16A34A]'
                      : selectedDetail.status === 'PENDING'
                        ? 'bg-[#FEF9E7] text-[#B45309]'
                        : 'bg-[#FEF2F2] text-[#DC2626]',
                  ]"
                >
                  {{ statusLabel(selectedDetail.status) }}
                </span>
              </div>

              <!-- Key-Value Metadata -->
              <div class="space-y-4 px-6 py-6 text-[14px]">
                <div class="flex items-center justify-between gap-4">
                  <span class="text-[#667085]">Recipient / Destination</span>
                  <span class="text-right font-semibold text-[#101828]">
                    {{ selectedDetail.destinationLabel || selectedDetail.description }}
                  </span>
                </div>
                <div class="flex items-center justify-between gap-4">
                  <span class="text-[#667085]">Destination Type</span>
                  <span class="text-right font-semibold text-[#101828]">
                    {{ destinationTypeLabel(selectedDetail.type) }}
                  </span>
                </div>
                <div class="flex items-center justify-between gap-4">
                  <span class="text-[#667085]">Timestamp</span>
                  <span class="text-right font-semibold text-[#101828]">
                    {{ formatReceiptTimestamp(selectedDetail.createdAt) }}
                  </span>
                </div>
                <div class="flex items-center justify-between gap-4">
                  <span class="text-[#667085]">Settlement Reference</span>
                  <span class="text-right font-mono text-[13px] font-semibold text-[#101828]">
                    Ref: {{ selectedDetail.reference }}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <!-- Footer Export Action -->
          <div class="flex items-center justify-between bg-white px-6 py-4">
            <button
              type="button"
              class="text-[13px] font-medium text-[#667085] hover:text-[#101828] cursor-pointer"
              @click="activityApi.downloadStatementPdf()"
            >
              Download Full PDF Statement
            </button>
            <button
              v-if="selectedDetail"
              type="button"
              class="inline-flex items-center gap-2 rounded-[10px] px-3 py-2 text-[14px] font-semibold text-[#101828] hover:bg-[#F5F6F8] cursor-pointer"
              @click="activityApi.downloadReceiptPdf(selectedDetail.id)"
            >
              <Upload class="h-4 w-4" />
              <span>Export</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </AppShell>
</template>
