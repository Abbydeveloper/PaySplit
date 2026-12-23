<script setup lang="ts">
import { Eye, EyeOff, Loader2 } from "lucide-vue-next";
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import AuthLayout from "@/components/AuthLayout.vue";
import { ApiError } from "@/lib/api";
import { authApi } from "@/lib/auth.api";
import { useAuthStore } from "@/stores/auth.store";

const router = useRouter();
const route = useRoute();
const auth = useAuthStore();

const email = ref("");
const password = ref("");
const rememberMe = ref(false);
const showPassword = ref(false);
const submitting = ref(false);
const errorMessage = ref<string | null>(null);

async function onSubmit() {
  errorMessage.value = null;
  submitting.value = true;
  try {
    const res = await authApi.login({
      email: email.value.trim(),
      password: password.value,
    });
    auth.setSession(res.user, res.accessToken);
    if (!res.user.emailVerified) {
      await router.push({ path: "/verify-email", query: { email: res.user.email } });
      return;
    }
    const rawRedirect = typeof route.query.redirect === "string" ? route.query.redirect : "/dashboard";
    const safeRedirect =
      rawRedirect.startsWith("/admin") && res.user.role !== "ADMIN" ? "/dashboard" : rawRedirect;
    await router.push(safeRedirect);
  } catch (err) {
    errorMessage.value = err instanceof ApiError ? err.message : "Unable to sign in. Try again.";
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <AuthLayout
    title="Welcome back!"
    subtitle="Please enter your details, to log in to your account"
  >
    <form novalidate @submit.prevent="onSubmit">
      <div class="space-y-5">
        <div
          v-if="errorMessage"
          role="alert"
          class="rounded-[10px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700"
        >
          {{ errorMessage }}
        </div>

        <div>
          <label for="login-email" class="block text-[13px] font-medium text-[#414141]">
            Email
          </label>
          <input
            id="login-email"
            v-model="email"
            type="email"
            required
            autocomplete="email"
            placeholder="Enter your email"
            class="mt-1.5 block h-[48px] w-full rounded-[10px] border border-[#E5E7EB] bg-white px-4 text-[14px] text-[#111827] placeholder:text-[#9A9A9A] focus:border-[#33A7F5] focus:outline-none focus:ring-2 focus:ring-[#33A7F5]/20 transition-colors"
          />
        </div>

        <div>
          <label for="login-password" class="block text-[13px] font-medium text-[#414141]">
            Password
          </label>
          <div class="relative mt-1.5">
            <input
              id="login-password"
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              required
              autocomplete="current-password"
              placeholder="••••••••"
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

        <div class="flex items-center justify-between pt-0.5">
          <label class="inline-flex items-center gap-2 text-[13px] text-[#414141] cursor-pointer select-none">
            <input
              v-model="rememberMe"
              type="checkbox"
              class="h-4 w-4 rounded border-[#D7D7D7] text-[#33A7F5] focus:ring-[#33A7F5]/30 cursor-pointer"
            />
            <span>Remember for 30 days</span>
          </label>
          <RouterLink
            to="/forgot-password"
            class="text-[13px] font-medium text-[#33A7F5] hover:text-[#2986C4] transition-colors"
          >
            Forgot password
          </RouterLink>
        </div>
      </div>

      <div class="-mx-6 sm:-mx-9 mt-6 border-t border-[#EBEBEB] pt-6 px-6 sm:px-9">
        <button
          type="submit"
          :disabled="submitting"
          class="inline-flex h-[48px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#33A7F5] px-4 text-[15px] font-medium text-white hover:bg-[#2986C4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5] disabled:opacity-60 cursor-pointer transition-colors"
        >
          <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
          <span>{{ submitting ? "Signing in..." : "Confirm" }}</span>
        </button>

        <p class="mt-4 text-center text-[14px] text-[#5F5F5F]">
          Don't have an account?
          <RouterLink
            to="/register"
            class="font-medium text-[#33A7F5] underline underline-offset-2 hover:text-[#2986C4] ml-1"
          >
            Create One
          </RouterLink>
        </p>
      </div>
    </form>
  </AuthLayout>
</template>
