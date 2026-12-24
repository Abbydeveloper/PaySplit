<script setup lang="ts">
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { Bell, CheckCheck, Loader2 } from "lucide-vue-next";
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import AppShell from "@/components/AppShell.vue";
import { activityApi } from "@/lib/activity.api";

const queryClient = useQueryClient();
const filter = ref<"ALL" | "UNREAD">("ALL");

const notificationsQuery = useQuery({
  queryKey: ["notifications"],
  queryFn: () => activityApi.listNotifications(),
});

const allNotifications = computed(() => notificationsQuery.data.value?.notifications ?? []);
const unreadCount = computed(() => notificationsQuery.data.value?.unreadCount ?? 0);
const visibleNotifications = computed(() =>
  filter.value === "UNREAD"
    ? allNotifications.value.filter((n) => !n.readAt)
    : allNotifications.value
);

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

        <div class="flex items-center gap-2.5">
          <div class="inline-flex rounded-xl border border-[#EBEBEB] bg-white p-1 text-xs">
            <button
              type="button"
              :class="[
                'rounded-lg px-3 py-1.5 font-medium transition-colors cursor-pointer',
                filter === 'ALL'
                  ? 'bg-[#144362] text-white'
                  : 'text-[#5F5F5F] hover:text-[#111827]',
              ]"
              @click="filter = 'ALL'"
            >
              All ({{ allNotifications.length }})
            </button>
            <button
              type="button"
              :class="[
                'rounded-lg px-3 py-1.5 font-medium transition-colors cursor-pointer',
                filter === 'UNREAD'
                  ? 'bg-[#144362] text-white'
                  : 'text-[#5F5F5F] hover:text-[#111827]',
              ]"
              @click="filter = 'UNREAD'"
            >
              Unread ({{ unreadCount }})
            </button>
          </div>

          <button
            v-if="unreadCount > 0"
            type="button"
            :disabled="markAllMutation.isPending.value"
            class="inline-flex items-center gap-1.5 rounded-xl border border-[#E1E1E1] bg-white px-4 py-2 text-xs font-semibold text-[#414141] hover:bg-[#F5F5F5] disabled:opacity-60 cursor-pointer"
            @click="markAllMutation.mutate()"
          >
            <Loader2 v-if="markAllMutation.isPending.value" class="h-3.5 w-3.5 animate-spin text-[#33A7F5]" />
            <CheckCheck v-else class="h-3.5 w-3.5 text-[#33A7F5]" />
            <span>{{ markAllMutation.isPending.value ? "Marking..." : "Mark all read" }}</span>
          </button>
        </div>
      </div>

      <section class="overflow-hidden rounded-2xl border border-[#EBEBEB] bg-white">
        <div
          v-if="notificationsQuery.isLoading.value"
          class="flex items-center justify-center gap-2 py-14 text-sm text-[#7C7C7C]"
        >
          <Loader2 class="h-4 w-4 animate-spin text-[#33A7F5]" />
          <span>Loading notifications...</span>
        </div>

        <div
          v-else-if="!visibleNotifications.length"
          class="py-14 text-center"
        >
          <Bell class="mx-auto h-7 w-7 text-[#9A9A9A]" />
          <p class="mt-2 text-sm font-semibold text-[#111827]">
            {{ filter === "UNREAD" ? "All caught up" : "No notifications yet" }}
          </p>
          <p class="mt-1 text-xs text-[#9A9A9A]">
            {{
              filter === "UNREAD"
                ? "You have no unread notifications right now."
                : "Alerts for KYC outcomes, salary deposits, and split runs will appear here."
            }}
          </p>
        </div>

        <ul v-else class="divide-y divide-[#F2F2F2]">
          <li
            v-for="n in visibleNotifications"
            :key="n.id"
            class="flex items-start justify-between gap-4 px-5 py-4 transition-colors"
            :class="!n.readAt ? 'bg-[#F2F7FB]/70' : ''"
          >
            <div class="flex items-start gap-3">
              <span
                class="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                :class="!n.readAt ? 'bg-[#33A7F5]' : 'bg-[#D7D7D7]'"
              />
              <div>
                <p class="text-sm font-semibold text-[#111827]">{{ n.title }}</p>
                <p class="mt-0.5 text-xs leading-relaxed text-[#5F5F5F]">{{ n.body }}</p>
                <p class="mt-1 text-[11px] text-[#9A9A9A]">
                  {{ new Date(n.createdAt).toLocaleString() }}
                </p>
              </div>
            </div>
            <button
              v-if="!n.readAt"
              type="button"
              :disabled="markReadMutation.isPending.value"
              class="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#D6EDFD] bg-white px-3 py-1.5 text-xs font-semibold text-[#33A7F5] hover:bg-[#EBF6FE] disabled:opacity-60 cursor-pointer"
              @click="markReadMutation.mutate(n.id)"
            >
              <Loader2
                v-if="markReadMutation.isPending.value && markReadMutation.variables.value === n.id"
                class="h-3 w-3 animate-spin"
              />
              <span>
                {{
                  markReadMutation.isPending.value && markReadMutation.variables.value === n.id
                    ? "Marking..."
                    : "Mark read"
                }}
              </span>
            </button>
          </li>
        </ul>
      </section>
    </div>
  </AppShell>
</template>
