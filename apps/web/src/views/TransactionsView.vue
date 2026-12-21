<script setup lang="ts">
import { formatMinorUnits } from "@paysplit/shared";
import { useQuery } from "@tanstack/vue-query";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Search,
  X,
} from "lucide-vue-next";
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import AppShell from "@/components/AppShell.vue";
import { activityApi, type TransactionDto } from "@/lib/activity.api";

const searchText = ref("");
const categoryTab = ref<"ALL" | "SALARY_IN" | "WALLET" | "BENEFICIARY_TRANSFER">("ALL");
const statusFilter = ref("");
const selectedTxId = ref<string | null>(null);

const txQuery = useQuery({
  queryKey: computed(() => ["transactions", searchText.value, statusFilter.value]),
  queryFn: () =>
    activityApi.listTransactions({
      search: searchText.value.trim() || undefined,
      status: statusFilter.value || undefined,
      limit: 50,
    }),
});

const detailQuery = useQuery({
  queryKey: computed(() => ["transaction-detail", selectedTxId.value]),
  queryFn: () => activityApi.getTransaction(selectedTxId.value!),
  enabled: computed(() => Boolean(selectedTxId.value)),
});

const transactions = computed(() => {
  const rows = txQuery.data.value?.transactions ?? [];
  if (categoryTab.value === "ALL") return rows;
  if (categoryTab.value === "WALLET") {
    return rows.filter(
      (r) => r.type === "WALLET_ALLOCATION" || r.type === "WALLET_TO_SALARY"
    );
  }
  return rows.filter((r) => r.type === categoryTab.value);
});

const selectedDetail = computed(() => detailQuery.data.value?.transaction ?? null);

function formatNgn(minor: string | number) {
  return formatMinorUnits(Number(minor), "NGN");
}

function formatDate(iso: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function openTx(tx: TransactionDto) {
  selectedTxId.value = tx.id;
}
</script>

<template>
  <AppShell>
    <div class="space-y-6">
      <!-- Header (exact Figma) -->
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-xl font-semibold text-[#111827]">Transactions</h1>
          <p class="mt-0.5 text-xs text-[#7C7C7C]">
            <RouterLink to="/dashboard" class="text-[#33A7F5] hover:underline">Dashboard</RouterLink>
            <span class="mx-1.5">/</span>
            <span>Transactions</span>
          </p>
        </div>

        <div class="flex items-center gap-2.5">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl border border-[#E1E1E1] bg-white px-4 py-2 text-xs font-semibold text-[#414141] hover:bg-[#F5F5F5] cursor-pointer"
            @click="activityApi.downloadStatementCsv()"
          >
            <FileSpreadsheet class="h-3.5 w-3.5 text-[#34C759]" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl bg-[#33A7F5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2986C4] cursor-pointer"
            @click="activityApi.downloadStatementPdf()"
          >
            <FileText class="h-3.5 w-3.5" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      <!-- Transactions Card -->
      <section class="rounded-2xl border border-[#EBEBEB] bg-white p-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <!-- Pill tabs -->
          <div class="inline-flex rounded-lg border border-[#EBEBEB] bg-[#F7F7F7] p-0.5 text-xs">
            <button
              v-for="tab in [
                { id: 'ALL', label: 'All Transactions' },
                { id: 'SALARY_IN', label: 'Salary In' },
                { id: 'WALLET', label: 'Wallets' },
                { id: 'BENEFICIARY_TRANSFER', label: 'Beneficiaries' },
              ] as const"
              :key="tab.id"
              type="button"
              :class="[
                'rounded-md px-3 py-1.5 font-medium transition-colors cursor-pointer',
                categoryTab === tab.id
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#7C7C7C] hover:text-[#111827]',
              ]"
              @click="categoryTab = tab.id"
            >
              {{ tab.label }}
            </button>
          </div>

          <!-- Search + Status filter -->
          <div class="flex items-center gap-2">
            <div class="relative">
              <Search class="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#9A9A9A]" />
              <input
                v-model="searchText"
                type="text"
                placeholder="Search reference or destination"
                class="w-56 rounded-lg border border-[#E6E6E6] bg-[#FBFBFB] py-1.5 pl-8 pr-3 text-xs text-[#111827] placeholder-[#9A9A9A] focus:border-[#33A7F5] focus:outline-none"
              />
            </div>
            <select
              v-model="statusFilter"
              class="rounded-lg border border-[#E6E6E6] bg-white px-3 py-1.5 text-xs text-[#414141] focus:border-[#33A7F5] focus:outline-none"
            >
              <option value="">All Statuses</option>
              <option value="SUCCESS">Success</option>
              <option value="PENDING">Pending</option>
              <option value="FAILED">Failed</option>
              <option value="REVERSED">Reversed</option>
            </select>
          </div>
        </div>

        <div v-if="transactions.length === 0" class="py-14 text-center">
          <p class="text-sm font-semibold text-[#111827]">No transactions found</p>
          <p class="mt-1 text-xs text-[#9A9A9A]">
            Incoming salary credits, wallet allocations, and beneficiary payouts will appear here.
          </p>
        </div>

        <div v-else class="mt-5 overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="border-b border-[#F0F0F0] text-[11px] font-medium text-[#9A9A9A]">
                <th class="pb-3 pr-4">Destination / Rule</th>
                <th class="pb-3 pr-4">Category</th>
                <th class="pb-3 pr-4">Reference</th>
                <th class="pb-3 pr-4">Date</th>
                <th class="pb-3 pr-4">Status</th>
                <th class="pb-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#F5F5F5]">
              <tr
                v-for="tx in transactions"
                :key="tx.id"
                class="cursor-pointer hover:bg-[#F7FAFC] transition-colors"
                @click="openTx(tx)"
              >
                <td class="py-3.5 pr-4 font-semibold text-[#111827]">
                  {{ tx.destinationLabel }}
                </td>
                <td class="py-3.5 pr-4">
                  <span class="rounded-md bg-[#F5F5F5] px-2 py-0.5 text-[11px] text-[#5F5F5F]">
                    {{ tx.type.replace(/_/g, " ") }}
                  </span>
                </td>
                <td class="py-3.5 pr-4 font-mono text-[11px] text-[#7C7C7C]">
                  {{ tx.reference }}
                </td>
                <td class="py-3.5 pr-4 text-[#7C7C7C]">{{ formatDate(tx.createdAt) }}</td>
                <td class="py-3.5 pr-4">
                  <span
                    :class="[
                      'rounded-full px-2.5 py-0.5 text-[10px] font-semibold',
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
                    'py-3.5 text-right font-bold tabular-nums',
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
      </section>
    </div>

    <!-- Figma Transaction Detail Modal -->
    <div
      v-if="selectedTxId"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
      @click.self="selectedTxId = null"
    >
      <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-semibold text-[#111827]">Transaction Details</h3>
          <button
            type="button"
            class="rounded-lg p-1 text-[#7C7C7C] hover:bg-[#F5F5F5] cursor-pointer"
            @click="selectedTxId = null"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div v-if="!selectedDetail" class="py-10 text-center text-xs text-[#7C7C7C]">
          Loading ledger record...
        </div>

        <div v-else class="mt-4 space-y-5">
          <div class="flex flex-col items-center rounded-2xl bg-[#F4F8FB] py-5 text-center">
            <span class="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-[#34C759]">
              <CheckCircle2 class="h-5 w-5" />
            </span>
            <p class="mt-2.5 text-2xl font-bold text-[#111827] tabular-nums">
              {{ formatNgn(selectedDetail.amountMinor) }}
            </p>
            <p class="mt-0.5 text-xs text-[#7C7C7C]">{{ selectedDetail.destinationLabel }}</p>
          </div>

          <dl class="space-y-2.5 text-xs">
            <div class="flex items-center justify-between">
              <dt class="text-[#7C7C7C]">Status</dt>
              <dd class="font-semibold text-[#34C759]">{{ selectedDetail.status }}</dd>
            </div>
            <div class="flex items-center justify-between">
              <dt class="text-[#7C7C7C]">Type</dt>
              <dd class="font-medium text-[#111827]">
                {{ selectedDetail.type.replace(/_/g, " ") }}
              </dd>
            </div>
            <div class="flex items-center justify-between">
              <dt class="text-[#7C7C7C]">Reference</dt>
              <dd class="font-mono text-[11px] text-[#111827]">{{ selectedDetail.reference }}</dd>
            </div>
            <div class="flex items-center justify-between">
              <dt class="text-[#7C7C7C]">Date</dt>
              <dd class="text-[#111827]">{{ formatDate(selectedDetail.createdAt) }}</dd>
            </div>
          </dl>

          <!-- Double-entry ledger breakdown -->
          <div v-if="selectedDetail.entries?.length" class="rounded-xl border border-[#EBEBEB] p-3">
            <p class="text-[11px] font-semibold text-[#5F5F5F]">Double-Entry Ledger Legs</p>
            <div class="mt-2 space-y-1.5 text-[11px]">
              <div
                v-for="e in selectedDetail.entries"
                :key="e.id"
                class="flex items-center justify-between"
              >
                <span class="text-[#5F5F5F]">
                  <span
                    :class="[
                      'mr-1.5 rounded px-1.5 py-0.5 text-[10px] font-semibold',
                      e.direction === 'CREDIT'
                        ? 'bg-emerald-50 text-[#34C759]'
                        : 'bg-slate-100 text-[#414141]',
                    ]"
                  >
                    {{ e.direction }}
                  </span>
                  {{ e.accountName }}
                </span>
                <span class="font-mono font-semibold text-[#111827]">
                  {{ formatNgn(e.amountMinor) }}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            class="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#33A7F5] py-2.5 text-xs font-semibold text-white hover:bg-[#2986C4] cursor-pointer"
            @click="activityApi.downloadReceiptPdf(selectedDetail.id)"
          >
            <Download class="h-4 w-4" />
            <span>Download Receipt (PDF)</span>
          </button>
        </div>
      </div>
    </div>
  </AppShell>
</template>
