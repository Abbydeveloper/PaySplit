import type { KycStatus } from "@paysplit/shared";
import { apiFetch } from "./api";

export interface AuthUser {
  id: string;
  role: "CUSTOMER" | "ADMIN";
  firstName: string;
  lastName: string;
  email: string;
  emailVerified: boolean;
  hasPassword?: boolean;
  countryCode: string | null;
  phoneNumber: string | null;
  expectedSalaryDay: number | null;
  kycStatus: KycStatus;
  notificationPrefs?: Record<string, unknown>;
  createdAt: string;
}

export interface AuthResponse {
  user: AuthUser;
  accessToken: string;
}

export const authApi = {
  register(payload: {
    firstName: string;
    lastName: string;
    email: string;
    password?: string;
    confirmPassword?: string;
  }) {
    return apiFetch<AuthResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
      skipAuthRetry: true,
    });
  },

  verifyEmail(token: string, email?: string) {
    return apiFetch<{ user: AuthUser }>("/auth/verify-email", {
      method: "POST",
      body: JSON.stringify(email ? { token, email } : { token }),
      skipAuthRetry: true,
    });
  },

  setPassword(payload: { password: string; confirmPassword: string }) {
    return apiFetch<{ user: AuthUser }>("/auth/set-password", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  resendVerification(email: string) {
    return apiFetch<{ sent: boolean }>("/auth/resend-verification", {
      method: "POST",
      body: JSON.stringify({ email }),
      skipAuthRetry: true,
    });
  },

  login(payload: { email: string; password: string }) {
    return apiFetch<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
      skipAuthRetry: true,
    });
  },

  adminLogin(payload: { email: string; password: string }) {
    return apiFetch<AuthResponse>("/auth/admin/login", {
      method: "POST",
      body: JSON.stringify(payload),
      skipAuthRetry: true,
    });
  },

  refresh() {
    return apiFetch<AuthResponse>("/auth/refresh", {
      method: "POST",
      skipAuthRetry: true,
    });
  },

  logout() {
    return apiFetch<void>("/auth/logout", {
      method: "POST",
      skipAuthRetry: true,
    });
  },

  forgotPassword(email: string) {
    return apiFetch<{ sent: boolean }>("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
      skipAuthRetry: true,
    });
  },

  resetPassword(payload: { token: string; password: string; confirmPassword: string }) {
    return apiFetch<{ reset: boolean }>("/auth/reset-password", {
      method: "POST",
      body: JSON.stringify(payload),
      skipAuthRetry: true,
    });
  },

  me() {
    return apiFetch<{ user: AuthUser }>("/auth/me");
  },

  updateProfile(payload: {
    firstName?: string;
    lastName?: string;
    countryCode?: string;
    phoneNumber?: string;
    expectedSalaryDay?: number | null;
    notificationPrefs?: Record<string, unknown>;
  }) {
    return apiFetch<{ user: AuthUser }>("/auth/profile", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  changePassword(payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) {
    return apiFetch<{ user: AuthUser }>("/auth/change-password", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};
