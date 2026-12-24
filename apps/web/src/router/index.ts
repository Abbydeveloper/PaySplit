import { createRouter, createWebHistory } from "vue-router";
import { useAuthStore } from "@/stores/auth.store";

const MarketingView = () => import("@/views/MarketingView.vue");
const HomeView = () => import("@/views/HomeView.vue");
const LoginView = () => import("@/views/auth/LoginView.vue");
const RegisterView = () => import("@/views/auth/RegisterView.vue");
const VerifyEmailView = () => import("@/views/auth/VerifyEmailView.vue");
const ForgotPasswordView = () => import("@/views/auth/ForgotPasswordView.vue");
const ResetPasswordView = () => import("@/views/auth/ResetPasswordView.vue");
const AdminLoginView = () => import("@/views/auth/AdminLoginView.vue");
const DashboardView = () => import("@/views/DashboardView.vue");
const WalletsView = () => import("@/views/WalletsView.vue");
const SplitRulesView = () => import("@/views/SplitRulesView.vue");
const TransactionsView = () => import("@/views/TransactionsView.vue");
const AnalyticsView = () => import("@/views/AnalyticsView.vue");
const NotificationsView = () => import("@/views/NotificationsView.vue");
const SettingsView = () => import("@/views/SettingsView.vue");
const AdminDashboardView = () => import("@/views/AdminDashboardView.vue");
const ProfileSetupView = () => import("@/views/onboarding/ProfileSetupView.vue");
const KycView = () => import("@/views/onboarding/KycView.vue");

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
    await auth.bootstrap(Boolean(to.meta.requiresAuth));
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
