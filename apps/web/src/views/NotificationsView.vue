<script setup lang="ts">
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { Bell, CheckCheck } from "lucide-vue-next";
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
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-2xl font-bold text-slate-900">Notifications</h1>
          <p class="text-sm text-slate-500">
            Real-time alerts for KYC outcomes, salary deposits, split runs, and transfers.
          </p>
        </div>
        <button
          v-if="(notificationsQuery.data.value?.unreadCount ?? 0) > 0"
          type="button"
          class="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          @click="markAllMutation.mutate()"
        >
          <CheckCheck class="h-4 w-4" />
          <span>Mark all read</span>
        </button>
      </div>

      <section class="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div
          v-if="!notificationsQuery.data.value?.notifications.length"
          class="p-10 text-center"
        >
          <Bell class="mx-auto h-8 w-8 text-slate-400" />
          <p class="mt-2 text-sm font-medium text-slate-700">No notifications yet</p>
        </div>

        <ul v-else class="divide-y divide-slate-100">
          <li
            v-for="n in notificationsQuery.data.value.notifications"
            :key="n.id"
            class="flex items-start justify-between gap-4 p-4"
            :class="!n.readAt ? 'bg-sky-50/40' : ''"
          >
            <div>
              <p class="text-sm font-semibold text-slate-900">{{ n.title }}</p>
              <p class="mt-0.5 text-sm text-slate-600">{{ n.body }}</p>
              <p class="mt-1 text-xs text-slate-400">
                {{ new Date(n.createdAt).toLocaleString() }}
              </p>
            </div>
            <button
              v-if="!n.readAt"
              type="button"
              class="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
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
