<script setup lang="ts">
import { CheckCircle2, Loader2, MailCheck } from "lucide-vue-next";
import { onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import AuthLayout from "@/components/AuthLayout.vue";
import { ApiError } from "@/lib/api";
import { authApi } from "@/lib/auth.api";
import { useAuthStore } from "@/stores/auth.store";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

const tokenInput = ref(typeof route.query.token === "string" ? route.query.token : "");
const targetEmail = ref(
  typeof route.query.email === "string" ? route.query.email : (auth.user?.email ?? "")
);
const verifying = ref(false);
const resending = ref(false);
const verified = ref(auth.isEmailVerified);
const errorMessage = ref<string | null>(null);
const infoMessage = ref<string | null>(null);

async function verifyToken(token: string) {
  errorMessage.value = null;
  infoMessage.value = null;
  verifying.value = true;
  try {
    const res = await authApi.verifyEmail(token.trim());
    auth.setUser(res.user);
    verified.value = true;
  } catch (err) {
    errorMessage.value =
      err instanceof ApiError ? err.message : "Verification token is invalid or expired.";
  } finally {
    verifying.value = false;
  }
}

async function handleResend() {
  if (!targetEmail.value.trim()) {
    errorMessage.value = "Enter your email address to resend verification.";
    return;
  }
  errorMessage.value = null;
  infoMessage.value = null;
  resending.value = true;
  try {
    await authApi.resendVerification(targetEmail.value.trim());
    infoMessage.value = "A fresh verification email has been sent.";
  } catch (err) {
    errorMessage.value = err instanceof ApiError ? err.message : "Could not resend email.";
  } finally {
    resending.value = false;
  }
}

onMounted(() => {
  if (tokenInput.value && !verified.value) {
    void verifyToken(tokenInput.value);
  }
});
</script>

<template>
  <AuthLayout
    :title="verified ? `Welcome to PaySplit, ${auth.user?.firstName ?? 'there'}!` : 'Please check your email'"
    :subtitle="
      verified
        ? 'Your email is verified. Continue setting up your profile or explore your dashboard.'
        : targetEmail
          ? `We sent a verification link to ${targetEmail}.`
          : 'Open the verification link from your inbox or paste your token below.'
    "
  >
    <!-- Post-verification welcome state matching Figma & FR-02 -->
    <div v-if="verified" class="space-y-5">
      <div class="flex justify-center">
        <span class="inline-flex h-14 w-14 items-center justify-center rounded-full bg-sky-50 text-sky-500">
          <CheckCircle2 class="h-9 w-9" />
        </span>
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 text-left">
        <div class="rounded-xl border border-slate-200 p-3.5">
          <p class="text-xs font-semibold uppercase tracking-wide text-sky-600">Step 1</p>
          <p class="mt-1 text-sm font-semibold text-slate-900">Profile &amp; Identity</p>
          <p class="mt-0.5 text-xs text-slate-500">Add country, phone, and complete KYC.</p>
        </div>
        <div class="rounded-xl border border-slate-200 p-3.5">
          <p class="text-xs font-semibold uppercase tracking-wide text-sky-600">Step 2</p>
          <p class="mt-1 text-sm font-semibold text-slate-900">Setup Checklist</p>
          <p class="mt-0.5 text-xs text-slate-500">Create Wallets, Beneficiaries &amp; Split Rules.</p>
        </div>
      </div>

      <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <button
          type="button"
          class="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer transition-colors"
          @click="router.push('/dashboard')"
        >
          Go to Dashboard
        </button>
        <button
          type="button"
          class="rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-600 cursor-pointer transition-colors"
          @click="router.push('/onboarding/profile')"
        >
          Continue Setup
        </button>
      </div>
    </div>

    <!-- Pending verification state -->
    <form v-else class="space-y-4" @submit.prevent="verifyToken(tokenInput)">
      <div
        v-if="errorMessage"
        role="alert"
        class="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
      >
        {{ errorMessage }}
      </div>
      <div
        v-if="infoMessage"
        role="status"
        class="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700"
      >
        {{ infoMessage }}
      </div>

      <div>
        <label for="verify-token" class="block text-sm font-medium text-slate-700">
          Verification token
        </label>
        <input
          id="verify-token"
          v-model="tokenInput"
          type="text"
          required
          placeholder="Paste verification token from email"
          class="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
        />
      </div>

      <button
        type="submit"
        :disabled="verifying || !tokenInput.trim()"
        class="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-600 disabled:opacity-60 cursor-pointer transition-colors"
      >
        <Loader2 v-if="verifying" class="h-4 w-4 animate-spin" />
        <MailCheck v-else class="h-4 w-4" />
        <span>{{ verifying ? "Verifying..." : "Verify email" }}</span>
      </button>

      <div class="pt-1 text-center text-sm text-slate-600">
        Didn't get the email?
        <button
          type="button"
          :disabled="resending"
          class="font-medium text-sky-600 hover:text-sky-700 disabled:opacity-60 cursor-pointer"
          @click="handleResend"
        >
          {{ resending ? "Sending..." : "Click to resend" }}
        </button>
      </div>
    </form>
  </AuthLayout>
</template>
