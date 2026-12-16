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
    const redirect = typeof route.query.redirect === "string" ? route.query.redirect : "/dashboard";
    await router.push(redirect);
  } catch (err) {
    errorMessage.value = err instanceof ApiError ? err.message : "Unable to sign in. Try again.";
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <AuthLayout title="Welcome back!" subtitle="Enter your details to access your PaySplit account.">
    <form class="space-y-4" novalidate @submit.prevent="onSubmit">
      <div
        v-if="errorMessage"
        role="alert"
        class="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
      >
        {{ errorMessage }}
      </div>

      <div>
        <label for="login-email" class="block text-sm font-medium text-slate-700">Email address</label>
        <input
          id="login-email"
          v-model="email"
          type="email"
          required
          autocomplete="email"
          placeholder="you@example.com"
          class="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
        />
      </div>

      <div>
        <div class="flex items-center justify-between">
          <label for="login-password" class="block text-sm font-medium text-slate-700">Password</label>
          <RouterLink
            to="/forgot-password"
            class="text-xs font-medium text-sky-600 hover:text-sky-700"
          >
            Forgot password?
          </RouterLink>
        </div>
        <div class="relative mt-1.5">
          <input
            id="login-password"
            v-model="password"
            :type="showPassword ? 'text' : 'password'"
            required
            autocomplete="current-password"
            placeholder="Enter your password"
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
      </div>

      <button
        type="submit"
        :disabled="submitting"
        class="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-sky-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 disabled:opacity-60 cursor-pointer transition-colors"
      >
        <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
        <span>{{ submitting ? "Signing in..." : "Sign in" }}</span>
      </button>

      <p class="pt-1 text-center text-sm text-slate-600">
        Don't have an account?
        <RouterLink to="/register" class="font-medium text-sky-600 hover:text-sky-700">
          Create one
        </RouterLink>
      </p>
    </form>
  </AuthLayout>
</template>
