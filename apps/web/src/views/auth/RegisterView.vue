<script setup lang="ts">
import { Eye, EyeOff, Loader2 } from "lucide-vue-next";
import { ref } from "vue";
import { useRouter } from "vue-router";
import AuthLayout from "@/components/AuthLayout.vue";
import { ApiError } from "@/lib/api";
import { authApi } from "@/lib/auth.api";
import { useAuthStore } from "@/stores/auth.store";

const router = useRouter();
const auth = useAuthStore();

const firstName = ref("");
const lastName = ref("");
const email = ref("");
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
    const res = await authApi.register({
      firstName: firstName.value.trim(),
      lastName: lastName.value.trim(),
      email: email.value.trim(),
      password: password.value,
      confirmPassword: confirmPassword.value,
    });
    auth.setSession(res.user, res.accessToken);
    await router.push({ path: "/verify-email", query: { email: res.user.email } });
  } catch (err) {
    errorMessage.value =
      err instanceof ApiError ? err.message : "Could not create your account. Please try again.";
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <AuthLayout
    title="Create an account"
    subtitle="Start automating your monthly salary allocations in minutes."
  >
    <form class="space-y-4" novalidate @submit.prevent="onSubmit">
      <div
        v-if="errorMessage"
        role="alert"
        class="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
      >
        {{ errorMessage }}
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label for="reg-first" class="block text-sm font-medium text-slate-700">First name</label>
          <input
            id="reg-first"
            v-model="firstName"
            type="text"
            required
            autocomplete="given-name"
            placeholder="Ada"
            class="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          />
        </div>
        <div>
          <label for="reg-last" class="block text-sm font-medium text-slate-700">Last name</label>
          <input
            id="reg-last"
            v-model="lastName"
            type="text"
            required
            autocomplete="family-name"
            placeholder="Okafor"
            class="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          />
        </div>
      </div>

      <div>
        <label for="reg-email" class="block text-sm font-medium text-slate-700">Email address</label>
        <input
          id="reg-email"
          v-model="email"
          type="email"
          required
          autocomplete="email"
          placeholder="ada@example.com"
          class="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
        />
      </div>

      <div>
        <label for="reg-password" class="block text-sm font-medium text-slate-700">Password</label>
        <div class="relative mt-1.5">
          <input
            id="reg-password"
            v-model="password"
            :type="showPassword ? 'text' : 'password'"
            required
            autocomplete="new-password"
            placeholder="Min. 8 chars, uppercase, lowercase & number"
            class="block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          />
          <button
            type="button"
            class="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600 cursor-pointer"
            :aria-label="showPassword ? 'Hide password' : 'Show password'"
            @click="showPassword = !showPassword"
          >
            <EyeOff v-if="showPassword" class="h-4 w-4" />
            <Eye v-else class="h-4 w-4" />
          </button>
        </div>
        <p class="mt-1 text-xs text-slate-500">
          Use at least 8 characters with uppercase, lowercase, and a number.
        </p>
      </div>

      <div>
        <label for="reg-confirm" class="block text-sm font-medium text-slate-700">
          Confirm password
        </label>
        <input
          id="reg-confirm"
          v-model="confirmPassword"
          :type="showPassword ? 'text' : 'password'"
          required
          autocomplete="new-password"
          placeholder="Re-enter your password"
          class="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
        />
      </div>

      <button
        type="submit"
        :disabled="submitting"
        class="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-sky-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 disabled:opacity-60 cursor-pointer transition-colors"
      >
        <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
        <span>{{ submitting ? "Creating account..." : "Continue" }}</span>
      </button>

      <p class="pt-1 text-center text-sm text-slate-600">
        Already have an account?
        <RouterLink to="/login" class="font-medium text-sky-600 hover:text-sky-700">
          Sign in
        </RouterLink>
      </p>
    </form>
  </AuthLayout>
</template>
