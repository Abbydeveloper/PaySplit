<script setup lang="ts">
import { CheckCircle2, Loader2 } from "lucide-vue-next";
import { ref } from "vue";
import { useRouter } from "vue-router";
import AppShell from "@/components/AppShell.vue";
import { ApiError } from "@/lib/api";
import { authApi } from "@/lib/auth.api";
import { useAuthStore } from "@/stores/auth.store";

const auth = useAuthStore();
const router = useRouter();

const countries = [
  { code: "NG", label: "Nigeria (+234)" },
  { code: "GB", label: "United Kingdom (+44)" },
  { code: "US", label: "United States (+1)" },
  { code: "CA", label: "Canada (+1)" },
];

const countryCode = ref(auth.user?.countryCode ?? "NG");
const phoneNumber = ref(auth.user?.phoneNumber ?? "");
const expectedSalaryDay = ref<number | null>(auth.user?.expectedSalaryDay ?? 25);
const submitting = ref(false);
const saved = ref(false);
const errorMessage = ref<string | null>(null);

async function onSubmit() {
  errorMessage.value = null;
  saved.value = false;
  submitting.value = true;
  try {
    const res = await authApi.updateProfile({
      countryCode: countryCode.value,
      phoneNumber: phoneNumber.value.trim(),
      expectedSalaryDay: expectedSalaryDay.value,
    });
    auth.setUser(res.user);
    saved.value = true;
  } catch (err) {
    errorMessage.value =
      err instanceof ApiError ? err.message : "Could not save profile details.";
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <AppShell>
    <div class="mx-auto max-w-xl">
      <div class="mb-6">
        <p class="text-xs font-semibold uppercase tracking-wide text-sky-600">Onboarding</p>
        <h1 class="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          Profile &amp; Salary Schedule
        </h1>
        <p class="mt-1 text-sm text-slate-600">
          Set your country and phone number to unlock the right KYC flow, plus your expected monthly
          salary day.
        </p>
      </div>

      <form
        class="rounded-2xl bg-white p-6 sm:p-8 shadow-sm ring-1 ring-slate-200 space-y-5"
        @submit.prevent="onSubmit"
      >
        <div
          v-if="errorMessage"
          role="alert"
          class="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
        >
          {{ errorMessage }}
        </div>
        <div
          v-if="saved"
          role="status"
          class="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800"
        >
          <CheckCircle2 class="h-4 w-4 shrink-0" />
          <span>Profile saved. Next step: complete identity verification (KYC).</span>
        </div>

        <div>
          <label for="profile-country" class="block text-sm font-medium text-slate-700">
            Country
          </label>
          <select
            id="profile-country"
            v-model="countryCode"
            required
            class="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          >
            <option v-for="c in countries" :key="c.code" :value="c.code">
              {{ c.label }}
            </option>
          </select>
        </div>

        <div>
          <label for="profile-phone" class="block text-sm font-medium text-slate-700">
            Phone number
          </label>
          <input
            id="profile-phone"
            v-model="phoneNumber"
            type="tel"
            required
            :placeholder="countryCode === 'NG' ? '+2348012345678 or 08012345678' : '+14155550100'"
            class="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          />
        </div>

        <div>
          <label for="profile-salary-day" class="block text-sm font-medium text-slate-700">
            Expected monthly salary day (1–31)
          </label>
          <input
            id="profile-salary-day"
            v-model.number="expectedSalaryDay"
            type="number"
            min="1"
            max="31"
            class="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          />
          <p class="mt-1 text-xs text-slate-500">
            Used to display your next expected salary and split date. Splits only run after a
            confirmed salary payment arrives.
          </p>
        </div>

        <div class="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            class="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            @click="router.push('/dashboard')"
          >
            Back to Dashboard
          </button>
          <button
            type="submit"
            :disabled="submitting"
            class="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-5 py-2 text-sm font-semibold text-white hover:bg-sky-600 disabled:opacity-60 cursor-pointer transition-colors"
          >
            <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
            <span>{{ submitting ? "Saving..." : "Save Profile" }}</span>
          </button>
        </div>
      </form>
    </div>
  </AppShell>
</template>
