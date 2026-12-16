<script setup lang="ts">
import { Loader2 } from "lucide-vue-next";
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import AuthLayout from "@/components/AuthLayout.vue";
import { ApiError } from "@/lib/api";
import { authApi } from "@/lib/auth.api";

const route = useRoute();
const router = useRouter();

const token = ref(typeof route.query.token === "string" ? route.query.token : "");
const password = ref("");
const confirmPassword = ref("");
const submitting = ref(false);
const errorMessage = ref<string | null>(null);

async function onSubmit() {
  errorMessage.value = null;
  if (password.value !== confirmPassword.value) {
    errorMessage.value = "Passwords do not match.";
    return;
  }

  submitting.value = true;
  try {
    await authApi.resetPassword({
      token: token.value.trim(),
      password: password.value,
      confirmPassword: confirmPassword.value,
    });
    await router.push("/login");
  } catch (err) {
    errorMessage.value =
      err instanceof ApiError ? err.message : "Reset link is invalid or has expired.";
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <AuthLayout title="Set a new password" subtitle="Choose a strong password for your account.">
    <form class="space-y-4" @submit.prevent="onSubmit">
      <div
        v-if="errorMessage"
        role="alert"
        class="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
      >
        {{ errorMessage }}
      </div>

      <div v-if="!route.query.token">
        <label for="reset-token" class="block text-sm font-medium text-slate-700">Reset token</label>
        <input
          id="reset-token"
          v-model="token"
          type="text"
          required
          class="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
        />
      </div>

      <div>
        <label for="reset-password" class="block text-sm font-medium text-slate-700">
          New password
        </label>
        <input
          id="reset-password"
          v-model="password"
          type="password"
          required
          autocomplete="new-password"
          class="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
        />
      </div>

      <div>
        <label for="reset-confirm" class="block text-sm font-medium text-slate-700">
          Confirm new password
        </label>
        <input
          id="reset-confirm"
          v-model="confirmPassword"
          type="password"
          required
          autocomplete="new-password"
          class="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
        />
      </div>

      <button
        type="submit"
        :disabled="submitting"
        class="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-600 disabled:opacity-60 cursor-pointer transition-colors"
      >
        <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
        <span>{{ submitting ? "Updating password..." : "Update password" }}</span>
      </button>
    </form>
  </AuthLayout>
</template>
