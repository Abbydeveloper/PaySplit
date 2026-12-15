<script setup lang="ts">
import { formatMinorUnits } from "@paysplit/shared";
import { useQuery } from "@tanstack/vue-query";
import { apiFetch } from "@/lib/api";

interface HealthResponse {
  status: string;
  service: string;
  database: string;
  timestamp: string;
}

const { data: health, isLoading, isError } = useQuery({
  queryKey: ["health"],
  queryFn: () => apiFetch<HealthResponse>("/health"),
  retry: false,
});

const sampleSalary = formatMinorUnits(60000000, "NGN");
</script>

<template>
  <main class="min-h-screen flex items-center justify-center p-6">
    <section class="w-full max-w-lg rounded-2xl bg-white p-8 shadow-sm ring-1 ring-slate-200">
      <h1 class="text-2xl font-semibold tracking-tight text-slate-900">PaySplit</h1>
      <p class="mt-2 text-sm text-slate-600">
        Automated salary splitting into Wallets and Beneficiaries. Example monthly salary:
        <span class="font-medium text-slate-900">{{ sampleSalary }}</span>.
      </p>

      <div class="mt-6 rounded-lg bg-slate-50 p-4 text-sm">
        <p class="font-medium text-slate-700">API Connection</p>
        <p v-if="isLoading" class="mt-1 text-slate-500">Checking API health...</p>
        <p v-else-if="isError" class="mt-1 text-amber-700">
          API offline (start <code class="font-mono">pnpm dev:api</code> to connect)
        </p>
        <p v-else class="mt-1 text-emerald-700">
          Connected to {{ health?.service }} (status: {{ health?.status }}, db: {{ health?.database }})
        </p>
      </div>
    </section>
  </main>
</template>
