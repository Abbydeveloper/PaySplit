<script setup lang="ts">
import { Eye, EyeOff, Globe, Loader2, X } from "lucide-vue-next";
import { ref } from "vue";
import { RouterLink, useRouter } from "vue-router";
import BrandLogo from "@/components/BrandLogo.vue";
import { ApiError } from "@/lib/api";
import { authApi } from "@/lib/auth.api";
import { useAuthStore } from "@/stores/auth.store";

const router = useRouter();
const auth = useAuthStore();

const email = ref("");
const password = ref("");
const rememberMe = ref(false);
const showPassword = ref(false);
const submitting = ref(false);
const errorMessage = ref<string | null>(null);
const legalModal = ref<"terms" | "privacy" | null>(null);

async function onSubmit() {
  errorMessage.value = null;
  submitting.value = true;
  try {
    const res = await authApi.adminLogin({
      email: email.value.trim(),
      password: password.value,
    });
    if (res.user.role !== "ADMIN") {
      errorMessage.value =
        "Administrator access required. This account does not have admin privileges.";
      return;
    }
    auth.setSession(res.user, res.accessToken);
    await router.push("/admin");
  } catch (err) {
    errorMessage.value =
      err instanceof ApiError ? err.message : "Unable to sign in as administrator.";
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="flex min-h-screen flex-col justify-between bg-white text-[#111827]">
    <!-- Top Subtle Header -->
    <header class="border-b border-[#F2F4F7]">
      <div class="mx-auto flex h-16 max-w-[1280px] items-center justify-between px-6 sm:px-10">
        <RouterLink to="/" class="focus:outline-none">
          <BrandLogo show-wordmark size="sm" />
        </RouterLink>
        <span class="rounded-full bg-[#F4F8FB] px-3 py-1 text-[11px] font-semibold text-[#144362]">
          Admin Portal
        </span>
      </div>
    </header>

    <!-- Centered Clean Full-Page White Form (Matches Figma Admin Login) -->
    <main class="flex flex-1 items-center justify-center px-6 py-14">
      <div class="w-full max-w-[420px]">
        <div class="text-center">
          <h1 class="text-[26px] font-semibold tracking-tight text-[#111827]">Welcome back!</h1>
          <p class="mt-2 text-[13px] text-[#7C7C7C]">
            Please enter your details, to log in to your account
          </p>
        </div>

        <form novalidate class="mt-8 space-y-5" @submit.prevent="onSubmit">
          <div
            v-if="errorMessage"
            role="alert"
            class="rounded-[10px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700"
          >
            {{ errorMessage }}
          </div>

          <div>
            <label for="admin-login-email" class="block text-[13px] font-medium text-[#414141]">
              Email
            </label>
            <input
              id="admin-login-email"
              v-model="email"
              type="email"
              required
              autocomplete="email"
              placeholder="Enter your email"
              class="mt-1.5 block h-[48px] w-full rounded-[10px] border border-[#E5E7EB] bg-white px-4 text-[14px] text-[#111827] placeholder:text-[#9A9A9A] transition-colors focus:border-[#33A7F5] focus:outline-none focus:ring-2 focus:ring-[#33A7F5]/20"
            />
          </div>

          <div>
            <label for="admin-login-password" class="block text-[13px] font-medium text-[#414141]">
              Password
            </label>
            <div class="relative mt-1.5">
              <input
                id="admin-login-password"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                required
                autocomplete="current-password"
                placeholder="••••••••"
                class="block h-[48px] w-full rounded-[10px] border border-[#E5E7EB] bg-white px-4 pr-11 text-[14px] text-[#111827] placeholder:text-[#9A9A9A] transition-colors focus:border-[#33A7F5] focus:outline-none focus:ring-2 focus:ring-[#33A7F5]/20"
              />
              <button
                type="button"
                class="absolute inset-y-0 right-0 flex cursor-pointer items-center px-3.5 text-[#7C7C7C] hover:text-[#414141]"
                :aria-label="showPassword ? 'Hide password' : 'Show password'"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" class="h-[18px] w-[18px]" />
                <Eye v-else class="h-[18px] w-[18px]" />
              </button>
            </div>
          </div>

          <div class="flex items-center justify-between pt-0.5">
            <label class="inline-flex cursor-pointer select-none items-center gap-2 text-[13px] text-[#667085]">
              <input
                v-model="rememberMe"
                type="checkbox"
                class="h-4 w-4 cursor-pointer rounded border-[#D7D7D7] text-[#33A7F5] focus:ring-[#33A7F5]/30"
              />
              <span>Remember for 30 days</span>
            </label>
            <RouterLink
              to="/forgot-password?from=admin"
              class="text-[13px] font-medium text-[#33A7F5] transition-colors hover:text-[#2986C4]"
            >
              Forgot password
            </RouterLink>
          </div>

          <div class="border-t border-[#F2F4F7] pt-5">
            <button
              type="submit"
              :disabled="submitting"
              class="inline-flex h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#33A7F5] px-4 text-[15px] font-medium text-white transition-colors hover:bg-[#2986C4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5] disabled:opacity-60"
            >
              <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
              <span>{{ submitting ? "Signing in..." : "Confirm" }}</span>
            </button>
          </div>
        </form>
      </div>
    </main>

    <!-- Bottom Legal & Locale Bar (Matches Figma Admin Login Footer) -->
    <footer class="border-t border-[#F2F4F7]">
      <div class="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-6 py-4 text-[12px] text-[#8A94A6] sm:px-10">
        <div class="flex items-center gap-5">
          <button
            type="button"
            class="cursor-pointer transition-colors hover:text-[#111827]"
            @click="legalModal = 'terms'"
          >
            Terms of Use
          </button>
          <button
            type="button"
            class="cursor-pointer transition-colors hover:text-[#111827]"
            @click="legalModal = 'privacy'"
          >
            Privacy Policy
          </button>
        </div>
        <div class="inline-flex items-center gap-2">
          <Globe class="h-3.5 w-3.5" />
          <span class="font-medium text-[#475467]">English</span>
          <span>United States</span>
        </div>
      </div>
    </footer>

    <!-- Legal Modal -->
    <div
      v-if="legalModal"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      @click.self="legalModal = null"
    >
      <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <div class="flex items-center justify-between">
          <h2 class="text-[16px] font-semibold text-[#111827]">
            {{ legalModal === "terms" ? "Admin Terms of Use" : "Admin Privacy Policy" }}
          </h2>
          <button
            type="button"
            class="cursor-pointer rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F3F4F6]"
            @click="legalModal = null"
          >
            <X class="h-4 w-4" />
          </button>
        </div>
        <p class="mt-3 text-[13px] leading-relaxed text-[#4B5563]">
          {{
            legalModal === "terms"
              ? "Access to the PaySplit Admin Portal is restricted to authorized personnel. Every KYC override, salary test pay-in, and payout retry is permanently recorded in the compliance audit log."
              : "PaySplit processes customer identity and ledger records strictly for payment compliance, KYC verification, and salary automation. Admin access is role-gated and monitored."
          }}
        </p>
        <div class="mt-5 flex justify-end">
          <button
            type="button"
            class="cursor-pointer rounded-xl bg-[#111827] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#1F2937]"
            @click="legalModal = null"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
