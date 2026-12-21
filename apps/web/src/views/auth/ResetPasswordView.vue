<script setup lang="ts">
import { Eye, EyeOff, Loader2 } from "lucide-vue-next";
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
const showPassword = ref(false);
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
  <AuthLayout
    title="Set a new password"
    subtitle="Choose a strong password for your PaySplit account"
  >
    <form novalidate @submit.prevent="onSubmit">
      <div class="space-y-4">
        <div
          v-if="errorMessage"
          role="alert"
          class="rounded-[10px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700"
        >
          {{ errorMessage }}
        </div>

        <div v-if="!route.query.token">
          <label for="reset-token" class="block text-[13px] font-medium text-[#414141]">
            Reset token
          </label>
          <input
            id="reset-token"
            v-model="token"
            type="text"
            required
            placeholder="Paste reset token from email"
            class="mt-1.5 block h-[48px] w-full rounded-[10px] border border-[#E5E7EB] bg-white px-4 text-[14px] font-mono text-[#111827] placeholder:font-sans placeholder:text-[#9A9A9A] focus:border-[#33A7F5] focus:outline-none focus:ring-2 focus:ring-[#33A7F5]/20 transition-colors"
          />
        </div>

        <div>
          <label for="reset-password" class="block text-[13px] font-medium text-[#414141]">
            New Password
          </label>
          <div class="relative mt-1.5">
            <input
              id="reset-password"
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              required
              autocomplete="new-password"
              placeholder="Enter new password"
              class="block h-[48px] w-full rounded-[10px] border border-[#E5E7EB] bg-white px-4 pr-11 text-[14px] text-[#111827] placeholder:text-[#9A9A9A] focus:border-[#33A7F5] focus:outline-none focus:ring-2 focus:ring-[#33A7F5]/20 transition-colors"
            />
            <button
              type="button"
              class="absolute inset-y-0 right-0 flex items-center px-3.5 text-[#7C7C7C] hover:text-[#414141] cursor-pointer"
              :aria-label="showPassword ? 'Hide password' : 'Show password'"
              @click="showPassword = !showPassword"
            >
              <EyeOff v-if="showPassword" class="h-[18px] w-[18px]" />
              <Eye v-else class="h-[18px] w-[18px]" />
            </button>
          </div>
        </div>

        <div>
          <label for="reset-confirm" class="block text-[13px] font-medium text-[#414141]">
            Confirm New Password
          </label>
          <input
            id="reset-confirm"
            v-model="confirmPassword"
            :type="showPassword ? 'text' : 'password'"
            required
            autocomplete="new-password"
            placeholder="Re-enter new password"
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
          <span>{{ submitting ? "Updating password..." : "Confirm" }}</span>
        </button>

        <p class="mt-4 text-center text-[14px] text-[#5F5F5F]">
          <RouterLink
            to="/login"
            class="font-medium text-[#33A7F5] underline underline-offset-2 hover:text-[#2986C4]"
          >
            Back to Sign in
          </RouterLink>
        </p>
      </div>
    </form>
  </AuthLayout>
</template>
