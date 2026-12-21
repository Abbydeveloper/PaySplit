<script setup lang="ts">
import { Eye, EyeOff, Loader2, Star } from "lucide-vue-next";
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import AuthLayout from "@/components/AuthLayout.vue";
import SuccessCheckBadge from "@/components/SuccessCheckBadge.vue";
import { ApiError } from "@/lib/api";
import { authApi } from "@/lib/auth.api";
import { useAuthStore } from "@/stores/auth.store";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

const initialToken = typeof route.query.token === "string" ? route.query.token : "";
const tokenInput = ref(initialToken);
const otpDigits = ref<string[]>(["", "", "", "", "", ""]);
const otpRefs = ref<Array<HTMLInputElement | null>>([]);
const useTokenMode = ref(initialToken.length > 6);

const targetEmail = ref(
  typeof route.query.email === "string" ? route.query.email : (auth.user?.email ?? "")
);
const verifying = ref(false);
const resending = ref(false);
const verified = ref(auth.isEmailVerified);

const password = ref("");
const confirmPassword = ref("");
const showPassword = ref(false);
const settingPassword = ref(false);

const errorMessage = ref<string | null>(null);
const infoMessage = ref<string | null>(null);

const needsPassword = computed(() => verified.value && auth.user?.hasPassword === false);
const showWelcome = computed(() => verified.value && !needsPassword.value);

const effectiveToken = computed(() =>
  useTokenMode.value ? tokenInput.value.trim() : otpDigits.value.join("").trim()
);

function setOtpRef(el: unknown, index: number) {
  otpRefs.value[index] = el instanceof HTMLInputElement ? el : null;
}

function handleOtpInput(index: number, event: Event) {
  const input = event.target as HTMLInputElement;
  const raw = input.value.trim();

  if (raw.length > 6) {
    tokenInput.value = raw;
    useTokenMode.value = true;
    return;
  }

  if (raw.length > 1) {
    const chars = raw.slice(0, 6).split("");
    for (let i = 0; i < 6; i++) {
      otpDigits.value[i] = chars[i] ?? "";
    }
    const nextIdx = Math.min(chars.length, 5);
    otpRefs.value[nextIdx]?.focus();
    return;
  }

  otpDigits.value[index] = raw;
  if (raw && index < 5) {
    otpRefs.value[index + 1]?.focus();
  }
}

function handleOtpKeydown(index: number, event: KeyboardEvent) {
  if (event.key === "Backspace" && !otpDigits.value[index] && index > 0) {
    otpRefs.value[index - 1]?.focus();
  } else if (event.key === "ArrowLeft" && index > 0) {
    otpRefs.value[index - 1]?.focus();
  } else if (event.key === "ArrowRight" && index < 5) {
    otpRefs.value[index + 1]?.focus();
  }
}

function handleOtpPaste(event: ClipboardEvent) {
  const pasted = event.clipboardData?.getData("text")?.trim() ?? "";
  if (!pasted) return;
  event.preventDefault();
  if (pasted.length > 6) {
    tokenInput.value = pasted;
    useTokenMode.value = true;
    return;
  }
  const chars = pasted.slice(0, 6).split("");
  for (let i = 0; i < 6; i++) {
    otpDigits.value[i] = chars[i] ?? "";
  }
  otpRefs.value[Math.min(chars.length, 5)]?.focus();
}

async function verifyToken(token: string) {
  if (!token.trim()) return;
  errorMessage.value = null;
  infoMessage.value = null;
  verifying.value = true;
  try {
    const res = await authApi.verifyEmail(token.trim(), targetEmail.value.trim() || undefined);
    auth.setUser(res.user);
    verified.value = true;
  } catch (err) {
    errorMessage.value =
      err instanceof ApiError ? err.message : "Verification code is invalid or expired.";
  } finally {
    verifying.value = false;
  }
}

async function handleSetPassword() {
  errorMessage.value = null;
  if (password.value !== confirmPassword.value) {
    errorMessage.value = "Passwords do not match.";
    return;
  }
  settingPassword.value = true;
  try {
    const res = await authApi.setPassword({
      password: password.value,
      confirmPassword: confirmPassword.value,
    });
    auth.setUser(res.user);
  } catch (err) {
    errorMessage.value =
      err instanceof ApiError ? err.message : "Could not save your password. Please try again.";
  } finally {
    settingPassword.value = false;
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
    infoMessage.value = "A fresh verification code has been sent.";
  } catch (err) {
    errorMessage.value = err instanceof ApiError ? err.message : "Could not resend email.";
  } finally {
    resending.value = false;
  }
}

onMounted(() => {
  if (initialToken && !verified.value) {
    if (initialToken.length === 6) {
      const chars = initialToken.split("");
      for (let i = 0; i < 6; i++) {
        otpDigits.value[i] = chars[i] ?? "";
      }
    }
    void verifyToken(initialToken);
  }
});
</script>

<template>
  <AuthLayout
    :wide="showWelcome"
    :hide-header="showWelcome"
    :hide-close="showWelcome"
    :title="
      showWelcome
        ? undefined
        : needsPassword
          ? 'Create your password'
          : 'Please check your email'
    "
    :subtitle="
      showWelcome
        ? undefined
        : needsPassword
          ? 'Set a strong password to secure your PaySplit account'
          : targetEmail
            ? `We've sent a code to ${targetEmail}`
            : 'Enter the 6-digit code sent to your inbox'
    "
  >
    <!-- Step 3: Post-verification Welcome Modal matching Figma 803x638 frame -->
    <div v-if="showWelcome" class="relative text-center">
      <div class="-mx-6 sm:-mx-10 -mt-8 sm:-mt-10">
        <SuccessCheckBadge :size="112" container-height="190px" />
      </div>

      <h1 class="relative z-10 mt-1 text-[26px] leading-[34px] font-semibold tracking-[-0.015em] text-[#111827]">
        Welcome to PaySplit, {{ auth.user?.firstName ?? "there" }}
      </h1>
      <p class="relative z-10 mx-auto mt-2 max-w-[560px] text-[14px] leading-[21px] text-[#7C7C7C]">
        Your account and security credentials are confirmed. Let's personalise your profile and set
        up your salary partitions in under 3 minutes.
      </p>

      <div class="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 text-left">
        <div class="rounded-[14px] border border-[#EBEBEB] bg-white p-5">
          <span
            class="inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F5] px-2.5 py-1 text-[12px] font-medium text-[#5F5F5F]"
          >
            <Star class="h-3.5 w-3.5 fill-[#9A9A9A] text-[#9A9A9A]" />
            Step 1
          </span>
          <p class="mt-3.5 text-[16px] font-semibold text-[#111827]">
            Profile &amp; Identity Verification
          </p>
          <p class="mt-1 text-[13px] text-[#7C7C7C]">Biometric liveness</p>
        </div>

        <div class="rounded-[14px] border border-[#EBEBEB] bg-white p-5">
          <span
            class="inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F5] px-2.5 py-1 text-[12px] font-medium text-[#5F5F5F]"
          >
            <Star class="h-3.5 w-3.5 fill-[#9A9A9A] text-[#9A9A9A]" />
            Step 2
          </span>
          <p class="mt-3.5 text-[16px] font-semibold text-[#111827]">Setup Checklist</p>
          <p class="mt-1 text-[13px] text-[#7C7C7C]">Income, vaults &amp; rules</p>
        </div>
      </div>

      <div class="-mx-6 sm:-mx-10 mt-8 border-t border-[#EBEBEB] pt-6 px-6 sm:px-10">
        <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <button
            type="button"
            class="inline-flex h-[48px] w-full items-center justify-center rounded-[10px] border border-[#D7D7D7] bg-white px-4 text-[15px] font-medium text-[#414141] hover:bg-[#F5F5F5] cursor-pointer transition-colors"
            @click="router.push('/dashboard')"
          >
            Go to Dashboard
          </button>
          <button
            type="button"
            class="inline-flex h-[48px] w-full items-center justify-center rounded-[10px] bg-[#33A7F5] px-4 text-[15px] font-medium text-white hover:bg-[#2986C4] cursor-pointer transition-colors"
            @click="router.push('/onboarding/profile')"
          >
            Continue to KYC
          </button>
        </div>
      </div>
    </div>

    <!-- Step 2: Set Password after email verification (Dojah-style progressive onboarding) -->
    <form v-else-if="needsPassword" novalidate @submit.prevent="handleSetPassword">
      <div class="space-y-4">
        <div
          v-if="errorMessage"
          role="alert"
          class="rounded-[10px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700"
        >
          {{ errorMessage }}
        </div>

        <div>
          <label for="setup-password" class="block text-[13px] font-medium text-[#414141]">
            Password
          </label>
          <div class="relative mt-1.5">
            <input
              id="setup-password"
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              required
              autocomplete="new-password"
              placeholder="Create a strong password"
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
          <p class="mt-1.5 text-[12px] text-[#7C7C7C]">
            Use at least 8 characters with uppercase, lowercase, and a number.
          </p>
        </div>

        <div>
          <label for="setup-confirm" class="block text-[13px] font-medium text-[#414141]">
            Confirm Password
          </label>
          <input
            id="setup-confirm"
            v-model="confirmPassword"
            :type="showPassword ? 'text' : 'password'"
            required
            autocomplete="new-password"
            placeholder="Re-enter your password"
            class="mt-1.5 block h-[48px] w-full rounded-[10px] border border-[#E5E7EB] bg-white px-4 text-[14px] text-[#111827] placeholder:text-[#9A9A9A] focus:border-[#33A7F5] focus:outline-none focus:ring-2 focus:ring-[#33A7F5]/20 transition-colors"
          />
        </div>
      </div>

      <div class="-mx-6 sm:-mx-9 mt-6 border-t border-[#EBEBEB] pt-6 px-6 sm:px-9">
        <button
          type="submit"
          :disabled="settingPassword"
          class="inline-flex h-[48px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#33A7F5] px-4 text-[15px] font-medium text-white hover:bg-[#2986C4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5] disabled:opacity-60 cursor-pointer transition-colors"
        >
          <Loader2 v-if="settingPassword" class="h-4 w-4 animate-spin" />
          <span>{{ settingPassword ? "Saving password..." : "Confirm" }}</span>
        </button>
      </div>
    </form>

    <!-- Step 1: Pending Email Verification Modal matching Figma 540x376 frame -->
    <form v-else novalidate @submit.prevent="verifyToken(effectiveToken)">
      <div class="space-y-5">
        <div
          v-if="errorMessage"
          role="alert"
          class="rounded-[10px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700"
        >
          {{ errorMessage }}
        </div>
        <div
          v-if="infoMessage"
          role="status"
          class="rounded-[10px] border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[13px] text-emerald-700"
        >
          {{ infoMessage }}
        </div>

        <div v-if="!useTokenMode" class="flex items-center justify-center gap-2 sm:gap-3" @paste="handleOtpPaste">
          <input
            v-for="(_, idx) in 6"
            :key="idx"
            :ref="(el) => setOtpRef(el, idx)"
            :value="otpDigits[idx]"
            type="text"
            inputmode="numeric"
            maxlength="6"
            :aria-label="`Verification code digit ${idx + 1}`"
            class="h-[52px] w-[46px] sm:h-[64px] sm:w-[64px] rounded-[12px] border border-[#E5E7EB] bg-white text-center text-[22px] font-medium text-[#111827] focus:border-[#33A7F5] focus:outline-none focus:ring-2 focus:ring-[#33A7F5]/20 transition-colors"
            @input="handleOtpInput(idx, $event)"
            @keydown="handleOtpKeydown(idx, $event)"
          />
        </div>

        <div v-else>
          <label for="verify-token" class="block text-[13px] font-medium text-[#414141]">
            Verification token
          </label>
          <input
            id="verify-token"
            v-model="tokenInput"
            type="text"
            required
            placeholder="Paste verification code from your email"
            class="mt-1.5 block h-[48px] w-full rounded-[10px] border border-[#E5E7EB] bg-white px-4 text-[14px] font-mono text-[#111827] placeholder:font-sans placeholder:text-[#9A9A9A] focus:border-[#33A7F5] focus:outline-none focus:ring-2 focus:ring-[#33A7F5]/20 transition-colors"
          />
        </div>

        <div class="text-center text-[14px] text-[#5F5F5F]">
          Didn't get a code?
          <button
            type="button"
            :disabled="resending"
            class="font-medium text-[#414141] underline underline-offset-2 hover:text-[#111827] disabled:opacity-60 cursor-pointer ml-1"
            @click="handleResend"
          >
            {{ resending ? "Sending..." : "Click to resend." }}
          </button>
        </div>
      </div>

      <div class="-mx-6 sm:-mx-9 mt-6 border-t border-[#EBEBEB] pt-6 px-6 sm:px-9">
        <button
          type="submit"
          :disabled="verifying || !effectiveToken"
          class="inline-flex h-[48px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#33A7F5] px-4 text-[15px] font-medium text-white hover:bg-[#2986C4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5] disabled:opacity-60 cursor-pointer transition-colors"
        >
          <Loader2 v-if="verifying" class="h-4 w-4 animate-spin" />
          <span>{{ verifying ? "Verifying..." : "Verify email" }}</span>
        </button>
      </div>
    </form>
  </AuthLayout>
</template>
