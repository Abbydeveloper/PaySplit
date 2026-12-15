import type { KycStatus } from "@paysplit/shared";
import { defineStore } from "pinia";
import { computed, ref } from "vue";

export interface AuthUser {
  id: string;
  role: "CUSTOMER" | "ADMIN";
  firstName: string;
  lastName: string;
  email: string;
  emailVerified: boolean;
  countryCode: string | null;
  phoneNumber: string | null;
  kycStatus: KycStatus;
}

export const useAuthStore = defineStore("auth", () => {
  const user = ref<AuthUser | null>(null);
  const accessToken = ref<string | null>(null);

  const isAuthenticated = computed(() => user.value !== null && accessToken.value !== null);
  const isAdmin = computed(() => user.value?.role === "ADMIN");
  const isKycApproved = computed(() => user.value?.kycStatus === "APPROVED");

  function setSession(nextUser: AuthUser, token: string) {
    user.value = nextUser;
    accessToken.value = token;
  }

  function clearSession() {
    user.value = null;
    accessToken.value = null;
  }

  return {
    user,
    accessToken,
    isAuthenticated,
    isAdmin,
    isKycApproved,
    setSession,
    clearSession,
  };
});
