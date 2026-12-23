import { createRouter, createWebHistory } from "vue-router";
import { useAuthStore } from "@/stores/auth.store";
import AdminDashboardView from "@/views/AdminDashboardView.vue";
import AnalyticsView from "@/views/AnalyticsView.vue";
import DashboardView from "@/views/DashboardView.vue";
import HomeView from "@/views/HomeView.vue";
import MarketingView from "@/views/MarketingView.vue";
import NotificationsView from "@/views/NotificationsView.vue";
import SettingsView from "@/views/SettingsView.vue";
import SplitRulesView from "@/views/SplitRulesView.vue";
import TransactionsView from "@/views/TransactionsView.vue";
import WalletsView from "@/views/WalletsView.vue";
import ForgotPasswordView from "@/views/auth/ForgotPasswordView.vue";
import AdminLoginView from "@/views/auth/AdminLoginView.vue";
import LoginView from "@/views/auth/LoginView.vue";
import RegisterView from "@/views/auth/RegisterView.vue";
import ResetPasswordView from "@/views/auth/ResetPasswordView.vue";
import VerifyEmailView from "@/views/auth/VerifyEmailView.vue";
import KycView from "@/views/onboarding/KycView.vue";
import ProfileSetupView from "@/views/onboarding/ProfileSetupView.vue";

export const router = createRouter({
  history: createWebHistory(),
  scrollBehavior(to) {
    if (to.hash) {
      return { el: to.hash, behavior: "smooth" };
    }
    return { top: 0 };
  },
  routes: [
    { path: "/", name: "marketing", component: MarketingView, meta: { guestOnly: true } },
    { path: "/app", name: "home", component: HomeView, meta: { guestOnly: true } },
    { path: "/login", name: "login", component: LoginView, meta: { guestOnly: true } },
    { path: "/register", name: "register", component: RegisterView, meta: { guestOnly: true } },
    { path: "/verify-email", name: "verify-email", component: VerifyEmailView },
    {
      path: "/forgot-password",
      name: "forgot-password",
      component: ForgotPasswordView,
      meta: { guestOnly: true },
    },
    {
      path: "/reset-password",
      name: "reset-password",
      component: ResetPasswordView,
      meta: { guestOnly: true },
    },
    {
      path: "/dashboard",
      name: "dashboard",
      component: DashboardView,
      meta: { requiresAuth: true, requiresCustomer: true, requiresEmailVerified: true },
    },
    {
      path: "/destinations",
      name: "destinations",
      component: WalletsView,
      meta: { requiresAuth: true, requiresCustomer: true, requiresEmailVerified: true },
    },
    {
      path: "/wallets",
      redirect: "/destinations",
    },
    {
      path: "/splits",
      name: "splits",
      component: SplitRulesView,
      meta: { requiresAuth: true, requiresCustomer: true, requiresEmailVerified: true },
    },
    {
      path: "/transactions",
      name: "transactions",
      component: TransactionsView,
      meta: { requiresAuth: true, requiresCustomer: true, requiresEmailVerified: true },
    },
    {
      path: "/analytics",
      name: "analytics",
      component: AnalyticsView,
      meta: { requiresAuth: true, requiresCustomer: true, requiresEmailVerified: true },
    },
    {
      path: "/notifications",
      name: "notifications",
      component: NotificationsView,
      meta: { requiresAuth: true, requiresCustomer: true, requiresEmailVerified: true },
    },
    {
      path: "/settings",
      name: "settings",
      component: SettingsView,
      meta: { requiresAuth: true, requiresCustomer: true, requiresEmailVerified: true },
    },
    {
      path: "/admin/login",
      name: "admin-login",
      component: AdminLoginView,
    },
    {
      path: "/admin",
      name: "admin",
      component: AdminDashboardView,
      meta: { requiresAuth: true, requiresAdmin: true },
    },
    {
      path: "/onboarding/profile",
      name: "onboarding-profile",
      component: ProfileSetupView,
      meta: { requiresAuth: true, requiresCustomer: true, requiresEmailVerified: true },
    },
    {
      path: "/onboarding/kyc",
      name: "onboarding-kyc",
      component: KycView,
      meta: { requiresAuth: true, requiresCustomer: true, requiresEmailVerified: true },
    },
  ],
});

function defaultHomeForRole(role?: string) {
  return role === "ADMIN" ? "/admin" : "/dashboard";
}

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  if (!auth.initialized) {
    await auth.bootstrap();
  }

  if (to.meta.requiresAdmin && !auth.isAuthenticated) {
    return { path: "/admin/login" };
  }

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { path: "/login", query: { redirect: to.fullPath } };
  }

  if (to.meta.requiresAdmin && auth.user?.role !== "ADMIN") {
    return { path: "/dashboard" };
  }

  if (to.meta.requiresCustomer && auth.user?.role === "ADMIN") {
    return { path: "/admin" };
  }

  if (to.meta.requiresEmailVerified && auth.isAuthenticated && !auth.isEmailVerified) {
    return { path: "/verify-email", query: { email: auth.user?.email } };
  }

  if (to.name === "admin-login" && auth.isAuthenticated) {
    return { path: defaultHomeForRole(auth.user?.role) };
  }

  if (to.meta.guestOnly && auth.isAuthenticated) {
    if (auth.user?.role === "ADMIN") {
      return { path: "/admin" };
    }
    if (auth.isEmailVerified) {
      return { path: "/dashboard" };
    }
  }

  return true;
});
