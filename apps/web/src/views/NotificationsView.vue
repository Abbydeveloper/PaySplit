<script setup lang="ts">
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { Bell, CheckCheck } from "lucide-vue-next";
import { RouterLink } from "vue-router";
import AppShell from "@/components/AppShell.vue";
import { activityApi } from "@/lib/activity.api";

const queryClient = useQueryClient();

const notificationsQuery = useQuery({
  queryKey: ["notifications"],
  queryFn: () => activityApi.listNotifications(),
});

const markReadMutation = useMutation({
  mutationFn: (id: string) => activityApi.markNotificationRead(id),
  onSuccess: async () => {
    await queryClient.invalidateQueries({ queryKey: ["notifications"] });
  },
});

const markAllMutation = useMutation({
  mutationFn: () => activityApi.markAllNotificationsRead(),
  onSuccess: async () => {
    await queryClient.invalidateQueries({ queryKey: ["notifications"] });
  },
});
</script>

<template>
  <AppShell>
    <div class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-xl font-semibold text-[#111827]">Notifications</h1>
          <p class="mt-0.5 text-xs text-[#7C7C7C]">
            <RouterLink to="/dashboard" class="text-[#33A7F5] hover:underline">Dashboard</RouterLink>
            <span class="mx-1.5">/</span>
            <span>Notifications</span>
          </p>
        </div>

        <button
          v-if="(notificationsQuery.data.value?.unreadCount ?? 0) > 0"
          type="button"
          class="inline-flex items-center gap-1.5 rounded-xl border border-[#E1E1E1] bg-white px-4 py-2 text-xs font-semibold text-[#414141] hover:bg-[#F5F5F5] cursor-pointer"
          @click="markAllMutation.mutate()"
        >
          <CheckCheck class="h-3.5 w-3.5 text-[#33A7F5]" />
          <span>Mark all read</span>
        </button>
      </div>

      <section class="rounded-2xl border border-[#EBEBEB] bg-white">
        <div
          v-if="!notificationsQuery.data.value?.notifications.length"
          class="py-14 text-center"
        >
          <Bell class="mx-auto h-7 w-7 text-[#9A9A9A]" />
          <p class="mt-2 text-sm font-semibold text-[#111827]">No notifications yet</p>
          <p class="mt-1 text-xs text-[#9A9A9A]">
            Alerts for KYC outcomes, salary deposits, and split runs will appear here.
          </p>
        </div>

        <ul v-else class="divide-y divide-[#F2F2F2]">
          <li
            v-for="n in notificationsQuery.data.value.notifications"
            :key="n.id"
            class="flex items-start justify-between gap-4 px-5 py-4"
            :class="!n.readAt ? 'bg-[#F2F7FB]/70' : ''"
          >
            <div>
              <p class="text-sm font-semibold text-[#111827]">{{ n.title }}</p>
              <p class="mt-0.5 text-xs text-[#5F5F5F]">{{ n.body }}</p>
              <p class="mt-1 text-[11px] text-[#9A9A9A]">
                {{ new Date(n.createdAt).toLocaleString() }}
              </p>
            </div>
            <button
              v-if="!n.readAt"
              type="button"
              class="shrink-0 rounded-xl border border-[#D6EDFD] bg-white px-3 py-1.5 text-xs font-semibold text-[#33A7F5] hover:bg-[#EBF6FE] cursor-pointer"
              @click="markReadMutation.mutate(n.id)"
            >
              Mark read
            </button>
          </li>
        </ul>
      </section>
    </div>
  </AppShell>
</template>
