<script setup lang="ts">
import { Loader2 } from "lucide-vue-next";
import { computed, ref } from "vue";
import { useRoute } from "vue-router";
import AuthLayout from "@/components/AuthLayout.vue";
import { ApiError } from "@/lib/api";
import { authApi } from "@/lib/auth.api";

const route = useRoute();
const loginPath = computed(() => (route.query.from === "admin" ? "/admin/login" : "/login"));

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
    title="Forgot password?"
    subtitle="Enter your email and we'll send you a reset link"
  >
    <div v-if="sent" class="text-center">
      <div class="rounded-[10px] border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-[14px] text-emerald-800">
        If an account exists for <strong>{{ email }}</strong>, a password reset link has been sent.
      </div>

      <div class="-mx-6 sm:-mx-9 mt-6 border-t border-[#EBEBEB] pt-6 px-6 sm:px-9">
        <RouterLink
          :to="loginPath"
          class="inline-flex h-[48px] w-full items-center justify-center rounded-[10px] bg-[#33A7F5] px-4 text-[15px] font-medium text-white hover:bg-[#2986C4] transition-colors"
        >
          Back to Sign in
        </RouterLink>
      </div>
    </div>

    <form v-else novalidate @submit.prevent="onSubmit">
      <div class="space-y-5">
        <div
          v-if="errorMessage"
          role="alert"
          class="rounded-[10px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700"
        >
          {{ errorMessage }}
        </div>

        <div>
          <label for="forgot-email" class="block text-[13px] font-medium text-[#414141]">
            Email
          </label>
          <input
            id="forgot-email"
            v-model="email"
            type="email"
            required
            autocomplete="email"
            placeholder="Enter your email"
            class="mt-1.5 block h-[48px] w-full rounded-[10px] border border-[#E5E7EB] bg-white px-4 text-[14px] text-[#111827] placeholder:text-[#9A9A9A] focus:border-[#33A7F5] focus:outline-none focus:ring-2 focus:ring-[#33A7F5]/20 transition-colors"
          />
        </div>
      </div>

      <div class="-mx-6 sm:-mx-9 mt-6 border-t border-[#EBEBEB] pt-6 px-6 sm:px-9">
        <button
          type="submit"
          :disabled="submitting"
          class="inline-flex h-[48px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#33A7F5] px-4 text-[15px] font-medium text-white hover:bg-[#2986C4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5] disabled:opacity-60 cursor-pointer transition-colors"
        >
          <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
          <span>{{ submitting ? "Sending link..." : "Send reset link" }}</span>
        </button>

        <p class="mt-4 text-center text-[14px] text-[#5F5F5F]">
          Remember your password?
          <RouterLink
            :to="loginPath"
            class="font-medium text-[#33A7F5] underline underline-offset-2 hover:text-[#2986C4] ml-1"
          >
            Sign in
          </RouterLink>
        </p>
      </div>
    </form>
  </AuthLayout>
</template>
