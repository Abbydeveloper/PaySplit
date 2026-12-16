<script setup lang="ts">
import { formatMinorUnits } from "@paysplit/shared";
import { ArrowRight } from "lucide-vue-next";
import BrandLogo from "@/components/BrandLogo.vue";

const sampleSalary = formatMinorUnits(60000000, "NGN");
</script>

<template>
  <div class="relative min-h-screen overflow-hidden bg-[#070D19] text-white flex flex-col">
    <div
      class="pointer-events-none absolute -top-40 left-1/2 h-[28rem] w-[44rem] -translate-x-1/2 rounded-full bg-sky-500/20 blur-3xl"
      aria-hidden="true"
    />

    <header class="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
      <BrandLogo show-wordmark light size="md" />
      <div class="flex items-center gap-3 text-sm">
        <RouterLink to="/login" class="px-3.5 py-2 text-slate-300 hover:text-white transition-colors">
          Sign in
        </RouterLink>
        <RouterLink
          to="/register"
          class="rounded-lg bg-sky-500 px-4 py-2 font-semibold text-white hover:bg-sky-400 transition-colors"
        >
          Create account
        </RouterLink>
      </div>
    </header>

    <main class="relative z-10 mx-auto flex flex-1 max-w-4xl flex-col items-center justify-center px-6 py-16 text-center">
      <span
        class="inline-flex items-center rounded-full bg-sky-500/15 px-3.5 py-1 text-xs font-medium text-sky-300 ring-1 ring-sky-400/30"
      >
        Automated Salary Partitioning · Built on Double-Entry Accounting
      </span>

      <h1 class="mt-6 text-4xl font-semibold tracking-tight sm:text-5xl leading-tight">
        We automate salary partitioning that ignites financial clarity.
      </h1>

      <p class="mt-5 max-w-2xl text-base text-slate-300">
        Receive your monthly salary (e.g. {{ sampleSalary }}) into a dedicated virtual collection
        account and automatically route fixed or percentage allocations to your Wallets and
        Beneficiaries every pay cycle.
      </p>

      <div class="mt-8 flex flex-wrap items-center justify-center gap-4">
        <RouterLink
          to="/register"
          class="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 hover:bg-sky-400 transition-colors"
        >
          <span>Get started free</span>
          <ArrowRight class="h-4 w-4" />
        </RouterLink>
        <RouterLink
          to="/login"
          class="rounded-xl border border-slate-700 px-6 py-3 text-sm font-medium text-slate-200 hover:bg-slate-800/60 transition-colors"
        >
          Sign in to your account
        </RouterLink>
      </div>
    </main>
  </div>
</template>
