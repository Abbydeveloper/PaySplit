<script setup lang="ts">
import { formatMinorUnits } from "@paysplit/shared";
import { useQuery } from "@tanstack/vue-query";
import { CheckCircle2, Circle, ShieldAlert } from "lucide-vue-next";
import { computed } from "vue";
import AppShell from "@/components/AppShell.vue";
import { accountsApi } from "@/lib/accounts.api";
import { splitsApi } from "@/lib/splits.api";
import { useAuthStore } from "@/stores/auth.store";

const auth = useAuthStore();

const walletsQuery = useQuery({
  queryKey: ["wallets"],
  queryFn: () => accountsApi.listWallets(),
});

const salaryQuery = useQuery({
  queryKey: ["salary-account"],
  queryFn: () => accountsApi.getSalaryAccount(),
});

const rulesQuery = useQuery({
  queryKey: ["split-rules"],
  queryFn: () => splitsApi.listRules(),
});

const activeRuleCount = computed(
  () => (rulesQuery.data.value?.rules ?? []).filter((r) => r.status === "ACTIVE").length
);

const greeting = computed(() => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
});

const nextExpectedSalaryLabel = computed(() => {
  const day = auth.user?.expectedSalaryDay;
  if (!day) return "Not set";
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth();
  const lastDayThisMonth = new Date(year, month + 1, 0).getDate();
  const targetDayThisMonth = Math.min(day, lastDayThisMonth);
  let candidate = new Date(year, month, targetDayThisMonth);
  if (candidate < new Date(year, month, now.getDate())) {
    month += 1;
    if (month > 11) {
      month = 0;
      year += 1;
    }
    const lastDayNext = new Date(year, month + 1, 0).getDate();
    candidate = new Date(year, month, Math.min(day, lastDayNext));
  }
  return candidate.toLocaleDateString("en-NG", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
});
</script>

<template>
  <AppShell>
    <!-- Deep navy hero banner matching Figma Dashboard -->
    <section
      class="relative overflow-hidden rounded-2xl bg-[#0B1220] px-6 py-7 text-white shadow-sm sm:px-8"
    >
      <div
        class="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-sky-500/20 blur-3xl"
        aria-hidden="true"
      />
      <div class="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-semibold tracking-tight">
            {{ greeting }}, {{ auth.user?.firstName ?? "there" }}
          </h1>
          <p class="mt-1 text-sm text-slate-300">
            Track your salary collection account, wallets, beneficiaries, and automated splits.
          </p>
        </div>

        <div v-if="!auth.isKycApproved" class="flex items-center gap-2 rounded-xl bg-amber-500/15 px-4 py-2.5 text-xs text-amber-200 ring-1 ring-amber-400/30">
          <ShieldAlert class="h-4 w-4 shrink-0 text-amber-300" />
          <span>KYC status: <strong>{{ auth.user?.kycStatus }}</strong> — payouts locked until approved</span>
        </div>
      </div>
    </section>

    <!-- 4 KPI summary cards matching Figma Dashboard -->
    <section class="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div class="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <p class="text-xs font-medium text-slate-500">Salary Account Balance</p>
        <p class="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
          {{ formatMinorUnits(salaryQuery.data.value?.salaryAccount?.balanceMinor ?? 0) }}
        </p>
        <p class="mt-1 text-xs text-slate-400">
          {{
            salaryQuery.data.value?.salaryAccount
              ? `${salaryQuery.data.value.salaryAccount.bankName} · ${salaryQuery.data.value.salaryAccount.accountNumber}`
              : "Provision dedicated account in My Wallets"
          }}
        </p>
      </div>
      <div class="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <p class="text-xs font-medium text-slate-500">Active Split Rules</p>
        <p class="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
          {{ activeRuleCount }}
        </p>
        <p class="mt-1 text-xs text-slate-400">
          <RouterLink to="/splits" class="text-sky-600 hover:underline">Manage rules &amp; Run Now</RouterLink>
        </p>
      </div>
      <div class="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <p class="text-xs font-medium text-slate-500">Total Wallet Balance</p>
        <p class="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
          {{ formatMinorUnits(walletsQuery.data.value?.totalWalletBalanceMinor ?? 0) }}
        </p>
        <p class="mt-1 text-xs text-slate-400">
          Across {{ walletsQuery.data.value?.wallets.length ?? 0 }} Wallets
        </p>
      </div>
      <div class="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <p class="text-xs font-medium text-slate-500">Next Expected Salary</p>
        <p class="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
          {{ nextExpectedSalaryLabel }}
        </p>
        <p class="mt-1 text-xs text-slate-400">Expected date (not confirmed)</p>
      </div>
    </section>

    <!-- Onboarding Checklist Card matching Figma -->
    <section
      v-if="auth.onboardingPercent < 100"
      class="mt-6 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200"
    >
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 class="text-base font-semibold text-slate-900">Complete your account setup</h2>
          <p class="text-sm text-slate-500">
            Finish onboarding to provision your dedicated salary collection account and activate
            automated splits.
          </p>
        </div>
        <div class="flex items-center gap-3">
          <div class="h-2.5 w-32 overflow-hidden rounded-full bg-slate-100">
            <div
              class="h-full rounded-full bg-sky-500 transition-all"
              :style="{ width: `${auth.onboardingPercent}%` }"
            />
          </div>
          <span class="text-sm font-semibold text-sky-600">{{ auth.onboardingPercent }}%</span>
        </div>
      </div>

      <ul class="mt-5 divide-y divide-slate-100">
        <li class="flex items-center justify-between py-3">
          <div class="flex items-center gap-3">
            <CheckCircle2 class="h-5 w-5 text-emerald-500" />
            <div>
              <p class="text-sm font-medium text-slate-900">Create account</p>
              <p class="text-xs text-slate-500">Your PaySplit credentials are active.</p>
            </div>
          </div>
          <span class="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
            Done
          </span>
        </li>

        <li class="flex items-center justify-between py-3">
          <div class="flex items-center gap-3">
            <CheckCircle2 v-if="auth.isEmailVerified" class="h-5 w-5 text-emerald-500" />
            <Circle v-else class="h-5 w-5 text-slate-300" />
            <div>
              <p class="text-sm font-medium text-slate-900">Verify email address</p>
              <p class="text-xs text-slate-500">Required before setting up your profile.</p>
            </div>
          </div>
          <span
            v-if="auth.isEmailVerified"
            class="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700"
          >
            Done
          </span>
          <RouterLink
            v-else
            to="/verify-email"
            class="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-600"
          >
            Verify
          </RouterLink>
        </li>

        <li class="flex items-center justify-between py-3">
          <div class="flex items-center gap-3">
            <CheckCircle2 v-if="auth.hasProfileSetup" class="h-5 w-5 text-emerald-500" />
            <Circle v-else class="h-5 w-5 text-slate-300" />
            <div>
              <p class="text-sm font-medium text-slate-900">Profile &amp; salary schedule</p>
              <p class="text-xs text-slate-500">Add country, phone number, and expected salary day.</p>
            </div>
          </div>
          <span
            v-if="auth.hasProfileSetup"
            class="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700"
          >
            Done
          </span>
          <RouterLink
            v-else
            to="/onboarding/profile"
            class="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-600"
          >
            Start
          </RouterLink>
        </li>

        <li class="flex items-center justify-between py-3">
          <div class="flex items-center gap-3">
            <CheckCircle2 v-if="auth.isKycApproved" class="h-5 w-5 text-emerald-500" />
            <Circle v-else class="h-5 w-5 text-slate-300" />
            <div>
              <p class="text-sm font-medium text-slate-900">Complete KYC &amp; liveness</p>
              <p class="text-xs text-slate-500">
                Verify your BVN/NIN + liveness to unlock your dedicated salary account &amp; payouts.
              </p>
            </div>
          </div>
          <span
            v-if="auth.isKycApproved"
            class="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700"
          >
            Approved
          </span>
          <RouterLink
            v-else
            to="/onboarding/kyc"
            class="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-600"
          >
            Start
          </RouterLink>
        </li>
      </ul>
    </section>
  </AppShell>
</template>
