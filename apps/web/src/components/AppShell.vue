<script setup lang="ts">
import { useQuery } from "@tanstack/vue-query";
import {
  Bell,
  LayoutDashboard,
  LogOut,
  ReceiptText,
  Settings,
  ShieldCheck,
  Split,
  Wallet,
} from "lucide-vue-next";
import { computed } from "vue";
import { useRouter } from "vue-router";
import { activityApi } from "@/lib/activity.api";
import { useAuthStore } from "@/stores/auth.store";
import BrandLogo from "./BrandLogo.vue";

const auth = useAuthStore();
const router = useRouter();

const notificationsQuery = useQuery({
  queryKey: ["notifications"],
  queryFn: () => activityApi.listNotifications(),
  enabled: computed(() => auth.isAuthenticated && auth.isEmailVerified),
});

const unreadCount = computed(() => notificationsQuery.data.value?.unreadCount ?? 0);

const navItems = computed(() => {
  const base = [
    { label: "Dashboard", to: "/dashboard", icon: LayoutDashboard },
    { label: "My Wallets", to: "/wallets", icon: Wallet },
    { label: "Split Rules", to: "/splits", icon: Split },
    { label: "Transactions", to: "/transactions", icon: ReceiptText },
    { label: "Profile & Setup", to: "/onboarding/profile", icon: Settings },
  ];
  if (auth.user?.role === "ADMIN") {
    base.push({ label: "Admin", to: "/admin", icon: ShieldCheck });
  }
  return base;
});

async function handleLogout() {
  await auth.logout();
  await router.push("/login");
}
</script>

<template>
  <div class="min-h-screen bg-slate-50 text-slate-900">
    <header class="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div class="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div class="flex items-center gap-8">
          <RouterLink to="/dashboard" class="focus:outline-none">
            <BrandLogo show-wordmark size="sm" />
          </RouterLink>

          <nav class="hidden md:flex items-center gap-1" aria-label="Main navigation">
            <RouterLink
              v-for="item in navItems"
              :key="item.label"
              :to="item.to"
              class="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              active-class="bg-sky-50 text-sky-700"
            >
              <component :is="item.icon" class="h-4 w-4" />
              <span>{{ item.label }}</span>
            </RouterLink>
          </nav>
        </div>

        <div class="flex items-center gap-3">
          <RouterLink
            to="/notifications"
            class="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Notifications"
          >
            <Bell class="h-4 w-4" />
            <span
              v-if="unreadCount > 0"
              class="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white"
            >
              {{ unreadCount }}
            </span>
          </RouterLink>

          <div class="hidden sm:block text-right">
            <p class="text-sm font-medium text-slate-900 leading-tight">
              {{ auth.user?.firstName }} {{ auth.user?.lastName }}
            </p>
            <p class="text-xs text-slate-500">{{ auth.user?.email }}</p>
          </div>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            @click="handleLogout"
          >
            <LogOut class="h-4 w-4" />
            <span class="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </div>
    </header>

    <main class="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <slot />
    </main>
  </div>
</template>
