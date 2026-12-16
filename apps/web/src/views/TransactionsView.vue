<script setup lang="ts">
import { TRANSACTION_STATUSES, TRANSACTION_TYPES, formatMinorUnits } from "@paysplit/shared";
import { useQuery } from "@tanstack/vue-query";
import { Download, FileText, ReceiptText, Search, X } from "lucide-vue-next";
import { computed, ref } from "vue";
import AppShell from "@/components/AppShell.vue";
import { activityApi, type TransactionDetailDto } from "@/lib/activity.api";

const typeFilter = ref("");
const statusFilter = ref("");
const search = ref("");
const selectedDetail = ref<TransactionDetailDto | null>(null);
const downloadError = ref<string | null>(null);

const queryParams = computed(() => ({
  type: typeFilter.value || undefined,
  status: statusFilter.value || undefined,
  search: search.value.trim() || undefined,
  limit: 50,
}));

const txnsQuery = useQuery({
  queryKey: computed(() => ["transactions", queryParams.value]),
  queryFn: () => activityApi.listTransactions(queryParams.value),
});

async function openDetail(id: string) {
  const res = await activityApi.getTransaction(id);
  selectedDetail.value = res.transaction;
}

async function handleDownload(fn: () => Promise<void>) {
  downloadError.value = null;
  try {
    await fn();
  } catch {
    downloadError.value = "Could not download file right now.";
  }
}
</script>

<template>
  <AppShell>
    <div class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-slate-900">Transactions &amp; Statements</h1>
          <p class="text-sm text-slate-500">
            Every movement is backed by balanced double-entry ledger entries.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            @click="handleDownload(() => activityApi.downloadStatementCsv(queryParams))"
          >
            <Download class="h-4 w-4" />
            <span>CSV Statement</span>
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl bg-[#071B34] px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-900 cursor-pointer"
            @click="handleDownload(() => activityApi.downloadStatementPdf(queryParams))"
          >
            <FileText class="h-4 w-4" />
            <span>PDF Statement</span>
          </button>
        </div>
      </div>

      <div
        v-if="downloadError"
        role="alert"
        class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
      >
        {{ downloadError }}
      </div>

      <!-- Filters -->
      <div class="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <div class="relative">
          <Search class="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            v-model="search"
            placeholder="Search reference or destination..."
            class="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <select v-model="typeFilter" class="rounded-lg border border-slate-300 px-3 py-2 text-sm">
          <option value="">All Types</option>
          <option v-for="t in TRANSACTION_TYPES" :key="t" :value="t">{{ t }}</option>
        </select>
        <select v-model="statusFilter" class="rounded-lg border border-slate-300 px-3 py-2 text-sm">
          <option value="">All Statuses</option>
          <option v-for="s in TRANSACTION_STATUSES" :key="s" :value="s">{{ s }}</option>
        </select>
      </div>

      <!-- Transactions Table -->
      <section class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div
          v-if="!txnsQuery.data.value?.transactions.length"
          class="p-10 text-center"
        >
          <ReceiptText class="mx-auto h-8 w-8 text-slate-400" />
          <p class="mt-2 text-sm font-medium text-slate-700">No transactions yet</p>
          <p class="mt-1 text-xs text-slate-500">
            Deposits, wallet allocations, beneficiary payouts, and reversals will appear here.
          </p>
        </div>

        <div v-else class="overflow-x-auto">
          <table class="min-w-full divide-y divide-slate-200 text-sm">
            <thead class="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th class="px-4 py-3">Date</th>
                <th class="px-4 py-3">Reference</th>
                <th class="px-4 py-3">Movement</th>
                <th class="px-4 py-3">Type</th>
                <th class="px-4 py-3">Status</th>
                <th class="px-4 py-3 text-right">Amount</th>
                <th class="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr
                v-for="t in txnsQuery.data.value.transactions"
                :key="t.id"
                class="hover:bg-slate-50"
              >
                <td class="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                  {{ new Date(t.createdAt).toLocaleString() }}
                </td>
                <td class="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-800">
                  {{ t.reference }}
                </td>
                <td class="px-4 py-3">
                  <p class="font-medium text-slate-900">
                    {{ t.sourceLabel }} → {{ t.destinationLabel }}
                  </p>
                  <p class="text-xs text-slate-500">{{ t.description }}</p>
                </td>
                <td class="whitespace-nowrap px-4 py-3 text-xs text-slate-600">{{ t.type }}</td>
                <td class="whitespace-nowrap px-4 py-3">
                  <span
                    class="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                    :class="
                      t.status === 'SUCCESS'
                        ? 'bg-emerald-50 text-emerald-700'
                        : t.status === 'FAILED' || t.status === 'REVERSED'
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-amber-50 text-amber-700'
                    "
                  >
                    {{ t.status }}
                  </span>
                </td>
                <td class="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold text-slate-900">
                  {{ formatMinorUnits(t.amountMinor) }}
                </td>
                <td class="whitespace-nowrap px-4 py-3 text-right">
                  <button
                    type="button"
                    class="mr-2 text-xs font-medium text-sky-600 hover:underline cursor-pointer"
                    @click="openDetail(t.id)"
                  >
                    Ledger
                  </button>
                  <button
                    type="button"
                    class="text-xs font-medium text-slate-600 hover:underline cursor-pointer"
                    @click="handleDownload(() => activityApi.downloadReceiptPdf(t.id))"
                  >
                    Receipt PDF
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Ledger Detail Panel -->
      <section
        v-if="selectedDetail"
        class="rounded-2xl border border-sky-200 bg-white p-6 shadow-sm"
      >
        <div class="flex items-start justify-between">
          <div>
            <p class="text-xs font-semibold uppercase text-sky-700">Double-Entry Audit Detail</p>
            <h2 class="mt-1 font-mono text-lg font-bold text-slate-900">
              {{ selectedDetail.reference }}
            </h2>
            <p class="text-xs text-slate-500">
              {{ selectedDetail.sourceLabel }} → {{ selectedDetail.destinationLabel }} ·
              {{ formatMinorUnits(selectedDetail.amountMinor) }}
            </p>
          </div>
          <button
            type="button"
            class="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
            @click="selectedDetail = null"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <ul class="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 px-4">
          <li
            v-for="entry in selectedDetail.entries"
            :key="entry.id"
            class="flex items-center justify-between py-2.5 text-xs"
          >
            <div>
              <span
                class="mr-2 rounded px-1.5 py-0.5 font-mono font-bold"
                :class="
                  entry.direction === 'DEBIT'
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-emerald-50 text-emerald-700'
                "
              >
                {{ entry.direction }}
              </span>
              <span class="font-medium text-slate-900">{{ entry.accountName }}</span>
              <span class="ml-2 font-mono text-slate-400">{{ entry.accountCode }}</span>
            </div>
            <span class="font-mono font-semibold text-slate-900">
              {{ formatMinorUnits(entry.amountMinor) }}
            </span>
          </li>
        </ul>
      </section>
    </div>
  </AppShell>
</template>
