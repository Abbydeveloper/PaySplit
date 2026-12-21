<script setup lang="ts">
import { Loader2 } from "lucide-vue-next";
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
const submitting = ref(false);
const errorMessage = ref<string | null>(null);

async function onSubmit() {
  errorMessage.value = null;

  if (!firstName.value.trim() || !lastName.value.trim() || !email.value.trim()) {
    errorMessage.value = "Please enter your first name, last name, and email address.";
    return;
  }

  submitting.value = true;
  try {
    const res = await authApi.register({
      firstName: firstName.value.trim(),
      lastName: lastName.value.trim(),
      email: email.value.trim(),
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
    subtitle="Enter your email to create account"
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

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label for="reg-first" class="block text-[13px] font-medium text-[#414141]">
              First Name
            </label>
            <input
              id="reg-first"
              v-model="firstName"
              type="text"
              required
              autocomplete="given-name"
              placeholder="Enter first name"
              class="mt-1.5 block h-[48px] w-full rounded-[10px] border border-[#E5E7EB] bg-white px-4 text-[14px] text-[#111827] placeholder:text-[#9A9A9A] focus:border-[#33A7F5] focus:outline-none focus:ring-2 focus:ring-[#33A7F5]/20 transition-colors"
            />
          </div>
          <div>
            <label for="reg-last" class="block text-[13px] font-medium text-[#414141]">
              Last Name
            </label>
            <input
              id="reg-last"
              v-model="lastName"
              type="text"
              required
              autocomplete="family-name"
              placeholder="Enter last name"
              class="mt-1.5 block h-[48px] w-full rounded-[10px] border border-[#E5E7EB] bg-white px-4 text-[14px] text-[#111827] placeholder:text-[#9A9A9A] focus:border-[#33A7F5] focus:outline-none focus:ring-2 focus:ring-[#33A7F5]/20 transition-colors"
            />
          </div>
        </div>

        <div>
          <label for="reg-email" class="block text-[13px] font-medium text-[#414141]">
            Email address
          </label>
          <input
            id="reg-email"
            v-model="email"
            type="email"
            required
            autocomplete="email"
            placeholder="Enter your email"
            class="mt-1.5 block h-[48px] w-full rounded-[10px] border border-[#E5E7EB] bg-white px-4 text-[14px] text-[#111827] placeholder:text-[#9A9A9A] focus:border-[#33A7F5] focus:outline-none focus:ring-2 focus:ring-[#33A7F5]/20 transition-colors"
          />
        </div>
      </div>

      <div class="-mx-6 sm:-mx-9 mt-7 border-t border-[#EBEBEB] pt-6 px-6 sm:px-9">
        <button
          type="submit"
          :disabled="submitting"
          class="inline-flex h-[48px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#33A7F5] px-4 text-[15px] font-medium text-white hover:bg-[#2986C4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5] disabled:opacity-60 cursor-pointer transition-colors"
        >
          <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
          <span>{{ submitting ? "Creating account..." : "Confirm" }}</span>
        </button>

        <p class="mt-4 text-center text-[14px] text-[#5F5F5F]">
          Already have an account?
          <RouterLink
            to="/login"
            class="font-medium text-[#33A7F5] underline underline-offset-2 hover:text-[#2986C4] ml-1"
          >
            Sign in
          </RouterLink>
        </p>
      </div>
    </form>
  </AuthLayout>
</template>
