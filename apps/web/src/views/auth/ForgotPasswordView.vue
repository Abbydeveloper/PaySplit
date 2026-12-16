<script setup lang="ts">
import { Loader2 } from "lucide-vue-next";
import { ref } from "vue";
import AuthLayout from "@/components/AuthLayout.vue";
import { ApiError } from "@/lib/api";
import { authApi } from "@/lib/auth.api";

const email = ref("");
const submitting = ref(false);
const sent = ref(false);
const errorMessage = ref<string | null>(null);

async function onSubmit() {
  errorMessage.value = null;
  submitting.value = true;
  try {
    await authApi.forgotPassword(email.value.trim());
    sent.value = true;
  } catch (err) {
    errorMessage.value = err instanceof ApiError ? err.message : "Could not process request.";
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <AuthLayout
    title="Reset your password"
    subtitle="Enter your account email and we'll send you a reset link."
  >
    <div v-if="sent" class="space-y-4 text-center">
      <div class="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
        If an account exists for <strong>{{ email }}</strong>, a password reset link has been sent.
      </div>
      <RouterLink
        to="/login"
        class="inline-block text-sm font-medium text-sky-600 hover:text-sky-700"
      >
        Back to sign in
      </RouterLink>
    </div>

    <form v-else class="space-y-4" @submit.prevent="onSubmit">
      <div
        v-if="errorMessage"
        role="alert"
        class="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
      >
        {{ errorMessage }}
      </div>

      <div>
        <label for="forgot-email" class="block text-sm font-medium text-slate-700">
          Email address
        </label>
        <input
          id="forgot-email"
          v-model="email"
          type="email"
          required
          autocomplete="email"
          placeholder="you@example.com"
          class="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
        />
      </div>

      <button
        type="submit"
        :disabled="submitting"
        class="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-600 disabled:opacity-60 cursor-pointer transition-colors"
      >
        <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
        <span>{{ submitting ? "Sending link..." : "Send reset link" }}</span>
      </button>

      <p class="pt-1 text-center text-sm text-slate-600">
        <RouterLink to="/login" class="font-medium text-sky-600 hover:text-sky-700">
          Back to sign in
        </RouterLink>
      </p>
    </form>
  </AuthLayout>
</template>
