import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { configureApiAuth } from "@/lib/api";
import { type AuthUser, authApi } from "@/lib/auth.api";

export const useAuthStore = defineStore("auth", () => {
  const user = ref<AuthUser | null>(null);
  const accessToken = ref<string | null>(null);
  const initialized = ref(false);

  const isAuthenticated = computed(() => user.value !== null && accessToken.value !== null);
  const isAdmin = computed(() => user.value?.role === "ADMIN");
  const isEmailVerified = computed(() => user.value?.emailVerified === true);
  const hasProfileSetup = computed(
    () => Boolean(user.value?.countryCode) && Boolean(user.value?.phoneNumber)
  );
  const isKycApproved = computed(() => user.value?.kycStatus === "APPROVED");

  const onboardingPercent = computed(() => {
    if (!user.value) return 0;
    let completed = 1; // Account created
    if (user.value.emailVerified) completed += 1;
    if (hasProfileSetup.value) completed += 1;
    if (isKycApproved.value) completed += 1;
    return Math.round((completed / 4) * 100);
  });

  function setSession(nextUser: AuthUser, token: string) {
    user.value = nextUser;
    accessToken.value = token;
  }

  function setUser(nextUser: AuthUser) {
    user.value = nextUser;
  }

  function clearSession() {
    user.value = null;
    accessToken.value = null;
  }

  async function tryRefresh(): Promise<string | null> {
    try {
      const data = await authApi.refresh();
      setSession(data.user, data.accessToken);
      return data.accessToken;
    } catch {
      clearSession();
      return null;
    }
  }

  async function bootstrap(): Promise<void> {
    if (initialized.value) return;
    configureApiAuth(() => accessToken.value, tryRefresh);
    await tryRefresh();
    initialized.value = true;
  }

  async function logout(): Promise<void> {
    try {
      await authApi.logout();
    } finally {
      clearSession();
    }
  }

  return {
    user,
    accessToken,
    initialized,
    isAuthenticated,
    isAdmin,
    isEmailVerified,
    hasProfileSetup,
    isKycApproved,
    onboardingPercent,
    setSession,
    setUser,
    clearSession,
    tryRefresh,
    bootstrap,
    logout,
  };
});
