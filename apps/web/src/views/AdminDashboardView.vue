<template>
  <div class="min-h-screen overflow-x-hidden bg-white text-[#111827]">
    <!-- Admin header (Figma: logo, Overview | Manage Users | Settings, search, bell, profile pill) -->
    <header class="sticky top-0 z-30 border-b border-[#F0F2F5] bg-white">
      <div class="mx-auto flex h-[72px] max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <button type="button" class="flex shrink-0 items-center focus:outline-none cursor-pointer" @click="goToTab('overview')">
          <BrandLogo show-wordmark size="sm" />
        </button>

        <nav class="hidden h-full items-center gap-9 md:flex" aria-label="Admin navigation">
          <button
            v-for="tab in navTabs"
            :key="tab.id"
            type="button"
            class="relative flex h-full items-center px-1 text-[13px] transition-colors cursor-pointer"
            :class="isNavActive(tab.id) ? 'font-semibold text-[#111827]' : 'text-[#8E95A2] hover:text-[#111827]'"
            @click="goToTab(tab.id)"
          >
            <span>{{ tab.label }}</span>
            <span v-if="isNavActive(tab.id)" class="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#33A7F5]" />
          </button>
        </nav>

        <div class="flex shrink-0 items-center gap-3">
          <button
            type="button"
            aria-label="Quick search"
            class="flex h-9 w-9 items-center justify-center rounded-[12px] border border-[#EBEBEB] bg-white text-[#414141] hover:border-[#D7D7D7] hover:bg-[#FAFAFA] transition-colors cursor-pointer"
            @click="showQuickSearch = true"
          >
            <Search class="h-4 w-4" :stroke-width="1.8" />
          </button>

          <div class="relative">
            <button
              type="button"
              aria-label="Admin alerts"
              class="relative flex h-9 w-9 items-center justify-center rounded-[12px] border border-[#EBEBEB] bg-white text-[#414141] hover:border-[#D7D7D7] hover:bg-[#FAFAFA] transition-colors cursor-pointer"
              @click="toggleAlerts"
            >
              <Bell class="h-4 w-4" :stroke-width="1.8" />
              <span v-if="alertBadgeCount > 0" class="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#EF4444]" />
            </button>
            <div
              v-if="showAlertsPopover"
              class="fixed inset-0 z-50 bg-black/35 backdrop-blur-[4px]"
              @click.self="showAlertsPopover = false"
            >
              <div
                class="mx-auto flex w-full max-w-[1280px] justify-end px-4 pt-[76px] sm:px-8"
                @click.self="showAlertsPopover = false"
              >
                <div
                  class="w-full max-w-[340px] overflow-hidden rounded-[16px] border border-[#EAECF0] bg-white shadow-[0_20px_48px_rgba(16,24,40,0.2)]"
                >
              <div class="flex items-center justify-between border-b border-[#F2F4F7] px-4 py-3.5">
                <div class="flex items-center gap-2">
                  <p class="text-[14px] font-semibold text-[#111827]">Notifications</p>
                  <span
                    v-if="unreadNotificationsCount > 0"
                    class="rounded-full bg-[#EFF8FF] px-2 py-0.5 text-[11px] font-semibold text-[#33A7F5]"
                  >
                    {{ unreadNotificationsCount }} new
                  </span>
                </div>
                <div class="flex items-center gap-2">
                  <button
                    v-if="unreadNotificationsCount > 0"
                    type="button"
                    class="text-[11px] font-medium text-[#33A7F5] hover:underline"
                    @click="markAllAlertsRead"
                  >
                    Mark all read
                  </button>
                  <button
                    type="button"
                    class="text-[12px] text-[#8E95A2] hover:text-[#111827]"
                    @click="showAlertsPopover = false"
                  >
                    ✕
                  </button>
                </div>
              </div>

              <!-- Filter tabs -->
              <div class="flex items-center gap-1 border-b border-[#F2F4F7] px-4 py-2 text-[11px]">
                <button
                  v-for="nf in alertFilterTabs"
                  :key="nf.value"
                  type="button"
                  class="rounded-[7px] px-2.5 py-1 font-medium transition-colors"
                  :class="alertFilter === nf.value ? 'bg-[#111827] text-white' : 'text-[#667085] hover:bg-[#F3F4F6] hover:text-[#111827]'"
                  @click="alertFilter = nf.value"
                >
                  {{ nf.label }} ({{ nf.count }})
                </button>
              </div>

              <!-- Individual actionable notifications -->
              <div class="max-h-[380px] divide-y divide-[#F2F4F7] overflow-y-auto">
                <div
                  v-for="item in filteredAdminNotifications"
                  :key="item.id"
                  class="px-4 py-3.5 transition-colors hover:bg-[#F9FAFB]"
                  :class="readAlertIds.has(item.id) ? 'bg-white' : 'bg-[#F8FBFF]'"
                >
                  <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0 flex-1">
                      <div class="flex items-center gap-1.5">
                        <span
                          v-if="!readAlertIds.has(item.id)"
                          class="h-2 w-2 shrink-0 rounded-full bg-[#33A7F5]"
                        />
                        <p class="truncate text-[12px] font-semibold text-[#111827]">{{ item.title }}</p>
                      </div>
                      <p class="mt-0.5 text-[11px] leading-relaxed text-[#667085]">{{ item.body }}</p>
                      <p class="mt-1 text-[10px] text-[#9CA3AF]">{{ formatDateTime(item.createdAt) }}</p>
                    </div>
                    <span class="shrink-0 rounded-[6px] px-2 py-0.5 text-[10px] font-medium" :class="item.badgeClass">
                      {{ item.badge }}
                    </span>
                  </div>

                  <div class="mt-2.5 flex flex-wrap items-center gap-2">
                    <button
                      v-if="item.kind === 'KYC' && item.userId"
                      type="button"
                      class="rounded-[7px] bg-[#33A7F5] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#1E95E6]"
                      @click="openKycReviewFromAlert(item.id, item.userId)"
                    >
                      Review User →
                    </button>
                    <button
                      v-if="item.kind === 'KYC' && item.userId"
                      type="button"
                      class="rounded-[7px] border border-[#BBF7D0] bg-[#ECFDF3] px-2.5 py-1 text-[11px] font-medium text-[#15803D] hover:bg-[#DCFCE7]"
                      @click="approveKycFromAlert(item.id, item.userId)"
                    >
                      Approve KYC
                    </button>
                    <button
                      v-if="item.kind === 'PAYOUT' && item.payoutId"
                      type="button"
                      class="rounded-[7px] bg-[#DC2626] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#B91C1C]"
                      @click="retryPayoutFromAlert(item.id, item.payoutId)"
                    >
                      Retry Payout
                    </button>
                    <button
                      v-if="item.kind === 'PAYOUT'"
                      type="button"
                      class="rounded-[7px] border border-[#EAECF0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#374151] hover:bg-[#F9FAFB]"
                      @click="openLedgerFromAlert(item.id)"
                    >
                      View in Ledger
                    </button>
                    <button
                      v-if="item.kind === 'SALARY' && item.tx"
                      type="button"
                      class="rounded-[7px] border border-[#EAECF0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#374151] hover:bg-[#F9FAFB]"
                      @click="openTxFromAlert(item.id, item.tx)"
                    >
                      View Receipt
                    </button>
                  </div>
                </div>

                <div v-if="filteredAdminNotifications.length === 0" class="px-4 py-10 text-center text-[12px] text-[#8E95A2]">
                  All caught up — no notifications in this category.
                </div>
              </div>

              <div class="flex items-center justify-between border-t border-[#F2F4F7] bg-[#FAFAFB] px-4 py-3 text-[11px]">
                <button type="button" class="font-medium text-[#33A7F5] hover:underline" @click="openUsersFiltered('PENDING')">
                  Pending KYC Queue
                </button>
                <button type="button" class="font-medium text-[#4B5563] hover:text-[#111827]" @click="showAlertsPopover = false; goToTab('ledger')">
                  Full Ledger →
                </button>
              </div>
                </div>
              </div>
            </div>
          </div>

          <div class="relative">
            <button
              type="button"
              class="flex h-9 items-center gap-2.5 rounded-[12px] border border-[#EBEBEB] bg-white pl-1.5 pr-3.5 hover:border-[#D7D7D7] hover:bg-[#FAFAFA] transition-colors cursor-pointer"
              @click="toggleProfileMenu"
            >
              <span class="flex h-6 w-6 items-center justify-center rounded-[8px] bg-[#111827] text-[10px] font-semibold text-white">{{ adminInitials }}</span>
              <span class="hidden text-[13px] font-medium text-[#111827] sm:inline">{{ auth.user?.firstName || "Admin" }}</span>
            </button>
            <div
              v-if="showProfileMenu"
              class="absolute right-0 z-40 mt-2 w-52 rounded-[12px] border border-[#EAECF0] bg-white py-1.5 shadow-[0_12px_32px_rgba(16,24,40,0.12)]"
            >
              <div class="border-b border-[#F2F4F7] px-3.5 py-2">
                <p class="truncate text-[13px] font-semibold">{{ adminFullName }}</p>
                <p class="truncate text-[11px] text-[#8E95A2]">{{ auth.user?.email }}</p>
              </div>
              <button
                type="button"
                class="flex w-full items-center gap-2 px-3.5 py-2 text-left text-[12px] text-[#344054] hover:bg-[#F9FAFB]"
                @click="showProfileMenu = false; goToTab('settings')"
              >
                <Settings class="h-3.5 w-3.5 text-[#667085]" /> Settings
              </button>
              <button
                type="button"
                class="flex w-full items-center gap-2 px-3.5 py-2 text-left text-[12px] text-[#DC2626] hover:bg-[#FEF2F2]"
                @click="handleAdminLogout"
              >
                <LogOut class="h-3.5 w-3.5" /> Sign Out
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="flex border-t border-[#F0F2F5] px-4 md:hidden">
        <button
          v-for="tab in navTabs"
          :key="tab.id"
          type="button"
          class="flex-1 py-2.5 text-center text-[12px]"
          :class="isNavActive(tab.id) ? 'border-b-2 border-[#33A7F5] font-semibold' : 'text-[#8E95A2]'"
          @click="goToTab(tab.id)"
        >
          {{ tab.label }}
        </button>
      </div>
    </header>

    <main class="mx-auto max-w-[1280px] px-4 py-7 sm:px-8">
      <div
        v-if="feedback"
        class="mb-5 flex items-center justify-between rounded-[12px] border px-4 py-3 text-[13px]"
        :class="feedback.type === 'error' ? 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]' : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'"
      >
        <span>{{ feedback.text }}</span>
        <button type="button" class="text-xs font-medium underline" @click="feedback = null">Dismiss</button>
      </div>

      <!-- OVERVIEW -->
      <section v-if="activeTab === 'overview'" class="space-y-6">
        <div>
          <h1 class="text-[26px] font-semibold tracking-tight">{{ greeting }}, {{ auth.user?.firstName || "Admin" }}!</h1>
          <p class="mt-1 text-[13px] text-[#8E95A2]">
            <span class="font-semibold text-[#111827]">{{ todayWeekday }},</span> {{ todayDate }}
          </p>
        </div>

        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <button type="button" :class="kpiCardClass" @click="goToTab('users')">
            <div class="flex items-center justify-between">
              <span class="text-[12px] text-[#374151]">Total Users</span>
              <ChevronRight class="h-4 w-4 text-[#6B7280]" />
            </div>
            <p class="mt-5 text-[28px] font-semibold">{{ totalUsersCount }}</p>
            <div class="mt-2 flex items-center justify-between text-[11px]">
              <span class="text-[#8E95A2]">Enrolled Employees</span>
              <span class="font-medium text-[#33A7F5]">Browse/view all</span>
            </div>
          </button>

          <button type="button" :class="kpiCardClass" @click="openUsersFiltered('APPROVED')">
            <div class="flex items-center justify-between">
              <span class="text-[12px] text-[#374151]">Verified Users</span>
              <ChevronRight class="h-4 w-4 text-[#6B7280]" />
            </div>
            <p class="mt-5 text-[28px] font-semibold">{{ verifiedUsersCount }}</p>
            <p class="mt-2 text-[11px] text-[#8E95A2]">{{ verificationRate }}% verification rate</p>
          </button>

          <button type="button" :class="kpiCardClass" @click="openUsersFiltered('PENDING')">
            <div class="flex items-center justify-between">
              <span class="text-[12px] text-[#374151]">Pending Verification</span>
              <ChevronRight class="h-4 w-4 text-[#6B7280]" />
            </div>
            <p class="mt-5 text-[28px] font-semibold">{{ pendingKycCount }}</p>
            <p class="mt-2 text-[11px] text-[#8E95A2]">Pending compliance ID review</p>
          </button>

          <button type="button" :class="kpiCardClass" @click="goToTab('ledger')">
            <div class="flex items-center justify-between">
              <span class="text-[12px] text-[#374151]">Total Salary Paid</span>
              <ChevronRight class="h-4 w-4 text-[#6B7280]" />
            </div>
            <p class="mt-5 text-[26px] font-semibold">{{ formatNaira(totalSalaryPaidMinor) }}</p>
            <p class="mt-2 text-[11px] text-[#8E95A2]">Disbursed to {{ overview?.activeSalaryAccounts ?? 0 }} employees</p>
          </button>
        </div>

        <div class="rounded-[18px] border border-[#F0F2F5] bg-[#F8F9FA] p-4">
          <div class="grid gap-4 lg:grid-cols-2">
            <!-- Recent Users -->
            <div class="flex flex-col rounded-[14px] border border-[#EFEFEF] bg-white p-5">
              <div class="flex items-center justify-between gap-3 pb-4">
                <h2 class="text-[14px] font-medium">Recent Users</h2>
                <div class="relative w-40">
                  <Search class="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
                  <input v-model="recentUserSearch" type="text" placeholder="Search" :class="searchInputClass" />
                </div>
              </div>
              <div class="overflow-x-auto">
                <table class="w-full text-left text-[12px]">
                  <thead>
                    <tr class="border-b border-[#F2F4F7] text-[11px] text-[#8E95A2]">
                      <th class="pb-2.5 pr-3 font-normal">Employee</th>
                      <th class="pb-2.5 pr-3 font-normal">Joined</th>
                      <th class="pb-2.5 pr-3 font-normal">Verification</th>
                      <th class="pb-2.5 pr-3 font-normal">Status</th>
                      <th class="pb-2.5 text-right font-normal">Action</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-[#F5F6F8]">
                    <tr v-for="u in filteredRecentUsers" :key="u.id" class="cursor-pointer hover:bg-[#F9FAFB]" @click="openUserDetail(u.id)">
                      <td class="py-3 pr-3">
                        <p class="truncate font-medium">{{ u.firstName }} {{ u.lastName }}</p>
                        <p class="truncate text-[11px] text-[#8E95A2]">{{ u.email }}</p>
                      </td>
                      <td class="whitespace-nowrap py-3 pr-3 text-[#4B5563]">{{ formatShortDate(u.createdAt) }}</td>
                      <td class="whitespace-nowrap py-3 pr-3 text-[#4B5563]">{{ kycLabel(u.kycStatus) }}</td>
                      <td class="py-3 pr-3">
                        <span class="inline-flex rounded-[6px] px-2 py-0.5 text-[11px] font-medium" :class="kycBadgeClass(u.kycStatus)">
                          {{ kycStateLabel(u.kycStatus) }}
                        </span>
                      </td>
                      <td class="py-3 text-right">
                        <button type="button" title="View user" :class="iconButtonClass" @click.stop="openUserDetail(u.id)">
                          <Eye class="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                    <tr v-if="filteredRecentUsers.length === 0">
                      <td colspan="5" class="py-8 text-center text-[#8E95A2]">No matching users found.</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div class="mt-auto flex items-center justify-between border-t border-[#F2F4F7] pt-3.5 text-[11px]">
                <span class="text-[#8E95A2]">Showing {{ filteredRecentUsers.length }} of {{ users.length }} activity entries</span>
                <button type="button" class="inline-flex items-center gap-0.5 font-medium text-[#33A7F5] hover:underline" @click="goToTab('users')">
                  View Full List <ChevronRight class="h-3 w-3" />
                </button>
              </div>
            </div>

            <!-- Recent Salary payment -->
            <div class="flex flex-col rounded-[14px] border border-[#EFEFEF] bg-white p-5">
              <div class="flex items-center justify-between gap-3 pb-4">
                <h2 class="text-[14px] font-medium">Recent Salary payment</h2>
                <div class="relative w-40">
                  <Search class="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
                  <input v-model="recentPaymentSearch" type="text" placeholder="Search" :class="searchInputClass" />
                </div>
              </div>
              <div class="overflow-x-auto">
                <table class="w-full text-left text-[12px]">
                  <thead>
                    <tr class="border-b border-[#F2F4F7] text-[11px] text-[#8E95A2]">
                      <th class="pb-2.5 pr-3 font-normal">Employee</th>
                      <th class="pb-2.5 pr-3 font-normal">Pay ID</th>
                      <th class="pb-2.5 pr-3 font-normal">Status</th>
                      <th class="pb-2.5 pr-3 font-normal">Amount</th>
                      <th class="pb-2.5 text-right font-normal">Action</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-[#F5F6F8]">
                    <tr v-for="tx in filteredRecentPayments" :key="tx.id" class="cursor-pointer hover:bg-[#F9FAFB]" @click="selectedTx = tx">
                      <td class="py-3 pr-3">
                        <div class="flex items-center gap-2.5">
                          <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E8F4FD] text-[#33A7F5]">
                            <ArrowDownLeft class="h-3.5 w-3.5" />
                          </span>
                          <div class="min-w-0">
                            <p class="truncate font-medium">{{ tx.userName }}</p>
                            <p class="truncate text-[11px] text-[#8E95A2]">{{ tx.userEmail }}</p>
                          </div>
                        </div>
                      </td>
                      <td class="whitespace-nowrap py-3 pr-3 text-[11px] text-[#4B5563]">{{ shortRef(tx.reference) }}</td>
                      <td class="py-3 pr-3">
                        <span class="inline-flex rounded-[6px] px-2 py-0.5 text-[11px] font-medium" :class="txStatusBadge(tx.status)">
                          {{ txStatusLabel(tx.status) }}
                        </span>
                      </td>
                      <td class="whitespace-nowrap py-3 pr-3 font-medium text-[#33A7F5]">+{{ formatNaira(tx.amountMinor) }}</td>
                      <td class="py-3 text-right">
                        <button type="button" title="View payment" :class="iconButtonClass" @click.stop="selectedTx = tx">
                          <Download class="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                    <tr v-if="filteredRecentPayments.length === 0">
                      <td colspan="5" class="py-8 text-center text-[#8E95A2]">No salary payments recorded yet.</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div class="mt-auto flex items-center justify-between border-t border-[#F2F4F7] pt-3.5 text-[11px]">
                <span class="text-[#8E95A2]">Showing {{ filteredRecentPayments.length }} of {{ salaryPayments.length }} activity entries</span>
                <button type="button" class="inline-flex items-center gap-0.5 font-medium text-[#33A7F5] hover:underline" @click="goToTab('ledger')">
                  View Full Ledger <ChevronRight class="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- MANAGE USERS: LIST -->
      <section v-else-if="activeTab === 'users' && !selectedUserId" class="space-y-6">
        <div>
          <h1 class="text-[22px] font-semibold tracking-tight">Users</h1>
          <p class="mt-1 text-[12px] text-[#8E95A2]">
            <button type="button" class="text-[#33A7F5] hover:underline" @click="goToTab('overview')">Dashboard</button>
            <span class="mx-1.5 text-[#CBD5E1]">/</span><span>Manage Users</span>
          </p>
        </div>

        <div class="grid gap-4 sm:grid-cols-3">
          <button type="button" :class="kpiCardClass" @click="kycFilter = 'ALL'">
            <div class="flex items-center justify-between">
              <span class="text-[12px] text-[#374151]">Total Users</span>
              <ChevronRight class="h-4 w-4 text-[#6B7280]" />
            </div>
            <p class="mt-4 text-[28px] font-semibold">{{ totalUsersCount }}</p>
            <p class="mt-1.5 text-[11px] text-[#8E95A2]">Enrolled Employees</p>
          </button>
          <button type="button" :class="kpiCardClass" @click="kycFilter = 'APPROVED'">
            <div class="flex items-center justify-between">
              <span class="text-[12px] text-[#374151]">Verified Users</span>
              <ChevronRight class="h-4 w-4 text-[#6B7280]" />
            </div>
            <p class="mt-4 text-[28px] font-semibold">{{ verifiedUsersCount }}</p>
            <p class="mt-1.5 text-[11px] text-[#8E95A2]">{{ verificationRate }}% verification rate</p>
          </button>
          <button type="button" :class="kpiCardClass" @click="kycFilter = 'PENDING'">
            <div class="flex items-center justify-between">
              <span class="text-[12px] text-[#374151]">Pending Verification</span>
              <ChevronRight class="h-4 w-4 text-[#6B7280]" />
            </div>
            <p class="mt-4 text-[28px] font-semibold">{{ pendingKycCount }}</p>
            <p class="mt-1.5 text-[11px] text-[#8E95A2]">Pending compliance ID review</p>
          </button>
        </div>

        <div class="rounded-[16px] border border-[#EFEFEF] bg-white p-5">
          <div class="flex flex-wrap items-center justify-between gap-3 pb-4">
            <h2 class="text-[14px] font-medium">All Employees</h2>
            <div class="flex flex-wrap items-center gap-2.5">
              <div class="relative w-56">
                <Search class="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
                <input v-model="userSearch" type="text" placeholder="Search" :class="searchInputClass" @input="usersPage = 1" />
              </div>
              <div class="flex items-center gap-1 rounded-[8px] border border-[#EAECF0] bg-[#F9FAFB] p-0.5 text-[11px]">
                <button
                  v-for="f in kycFilters"
                  :key="f.value"
                  type="button"
                  class="rounded-[6px] px-2.5 py-1 font-medium"
                  :class="kycFilter === f.value ? 'bg-white text-[#111827] shadow-sm' : 'text-[#667085] hover:text-[#111827]'"
                  @click="kycFilter = f.value; usersPage = 1"
                >
                  {{ f.label }}
                </button>
              </div>
            </div>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left text-[12px]">
              <thead>
                <tr class="border-b border-[#F2F4F7] text-[11px] text-[#8E95A2]">
                  <th class="pb-3 pr-4 font-normal">Employee</th>
                  <th class="pb-3 pr-4 font-normal">Country</th>
                  <th class="pb-3 pr-4 font-normal">Joined Date</th>
                  <th class="pb-3 pr-4 font-normal">KYC Verification</th>
                  <th class="pb-3 pr-4 font-normal">Salary Account</th>
                  <th class="pb-3 pr-4 font-normal">Split Rules</th>
                  <th class="pb-3 text-right font-normal">Action</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#F5F6F8]">
                <tr v-for="u in pagedUsers" :key="u.id" class="cursor-pointer hover:bg-[#F9FAFB]" @click="openUserDetail(u.id)">
                  <td class="py-3.5 pr-4">
                    <p class="font-medium">{{ u.firstName }} {{ u.lastName }}</p>
                    <p class="text-[11px] text-[#8E95A2]">{{ u.email }}</p>
                  </td>
                  <td class="py-3.5 pr-4 text-[#4B5563]">{{ countryLabel(u.countryCode) }}</td>
                  <td class="whitespace-nowrap py-3.5 pr-4 text-[#4B5563]">{{ formatShortDate(u.createdAt) }}</td>
                  <td class="py-3.5 pr-4">
                    <p class="font-medium" :class="kycTextClass(u.kycStatus)">{{ kycLabel(u.kycStatus) }}</p>
                    <p class="text-[11px] text-[#8E95A2]">{{ u.emailVerified ? "Email verified" : "Email unverified" }}</p>
                  </td>
                  <td class="py-3.5 pr-4 text-[#4B5563]">
                    <template v-if="u.salaryAccount">
                      <p class="font-medium text-[#111827]">{{ u.salaryAccount.bankName }}</p>
                      <p class="text-[11px] text-[#8E95A2]">{{ u.salaryAccount.accountNumber }}</p>
                    </template>
                    <span v-else class="text-[#9CA3AF]">Not provisioned</span>
                  </td>
                  <td class="py-3.5 pr-4 text-[#4B5563]">{{ u.counts.splitRules }}</td>
                  <td class="py-3.5 text-right" @click.stop>
                    <div class="inline-flex items-center gap-2">
                      <button
                        v-if="u.salaryAccount"
                        type="button"
                        class="rounded-[6px] bg-[#33A7F5] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#1E95E6]"
                        @click="openPayInConfirm(u)"
                      >
                        Pay Salary
                      </button>
                      <button
                        v-else-if="u.kycStatus !== 'APPROVED'"
                        type="button"
                        class="rounded-[6px] border border-[#33A7F5] px-2.5 py-1 text-[11px] font-medium text-[#33A7F5] hover:bg-[#EFF8FF]"
                        @click="handleKycDecision({ userId: u.id, status: 'APPROVED' })"
                      >
                        Verify KYC
                      </button>
                      <button type="button" title="View employee" :class="iconButtonClass" @click="openUserDetail(u.id)">
                        <Eye class="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
                <tr v-if="pagedUsers.length === 0">
                  <td colspan="7" class="py-10 text-center text-[#8E95A2]">No employees match your search or filter.</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="mt-4 flex items-center justify-between border-t border-[#F2F4F7] pt-3.5 text-[11px] text-[#8E95A2]">
            <span>Showing {{ pagedUsers.length }} of {{ filteredUsers.length }} activity entries</span>
            <div class="flex items-center gap-1.5">
              <button type="button" :class="pagerButtonClass" :disabled="usersPage <= 1" @click="usersPage--">
                <ChevronLeft class="h-3.5 w-3.5" />
              </button>
              <span class="flex h-6 w-6 items-center justify-center rounded-full bg-[#111827] text-[11px] font-semibold text-white">{{ usersPage }}</span>
              <span>/ {{ totalUsersPages }}</span>
              <button type="button" :class="pagerButtonClass" :disabled="usersPage >= totalUsersPages" @click="usersPage++">
                <ChevronRight class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- MANAGE USERS: USER DETAIL -->
      <section v-else-if="activeTab === 'users' && selectedUserId" class="space-y-6">
        <div>
          <h1 class="text-[22px] font-semibold tracking-tight">Users</h1>
          <p class="mt-1 text-[12px] text-[#8E95A2]">
            <button type="button" class="text-[#33A7F5] hover:underline" @click="goToTab('overview')">Dashboard</button>
            <span class="mx-1.5 text-[#CBD5E1]">/</span>
            <button type="button" class="text-[#33A7F5] hover:underline" @click="closeUserDetail">Manage Users</button>
            <span class="mx-1.5 text-[#CBD5E1]">/</span>
            <span>{{ userDetail ? `${userDetail.firstName} ${userDetail.lastName}` : "Loading" }}</span>
          </p>
        </div>

        <div v-if="loadingUserDetail" class="rounded-[16px] border border-[#EFEFEF] p-12 text-center text-[13px] text-[#8E95A2]">
          Loading user profile...
        </div>

        <template v-else-if="userDetail">
          <!-- Soft Gray Identity Banner Card (Exact Figma) -->
          <div class="flex flex-wrap items-center justify-between gap-4 rounded-[16px] bg-[#F8F9FA] px-6 py-5">
            <div class="flex items-center gap-4">
              <div class="flex h-14 w-14 items-center justify-center rounded-full bg-[#111827] text-[16px] font-semibold text-white">
                {{ userDetail.firstName[0] }}{{ userDetail.lastName[0] }}
              </div>
              <div>
                <div class="flex items-center gap-2.5">
                  <h2 class="text-[20px] font-semibold text-[#111827]">{{ userDetail.firstName }} {{ userDetail.lastName }}</h2>
                  <span class="rounded-[6px] px-2.5 py-0.5 text-[11px] font-medium" :class="kycBadgeClass(userDetail.kycStatus)">
                    {{ kycLabel(userDetail.kycStatus) }}
                  </span>
                </div>
                <p class="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#667085]">
                  <span>{{ userDetail.email }}</span>
                  <span>Country: {{ countryLabel(userDetail.countryCode) }}</span>
                  <span>Joined: {{ formatIsoDate(userDetail.createdAt) }}</span>
                </p>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button
                v-if="userDetail.kycStatus !== 'APPROVED'"
                type="button"
                class="rounded-[8px] bg-[#15803D] px-3.5 py-2 text-[12px] font-medium text-white hover:bg-[#166534]"
                @click="handleKycDecision({ userId: userDetail.id, status: 'APPROVED' })"
              >
                Approve KYC
              </button>
              <button
                v-if="userDetail.kycStatus !== 'REJECTED'"
                type="button"
                class="rounded-[8px] border border-[#FECACA] bg-white px-3.5 py-2 text-[12px] font-medium text-[#DC2626] hover:bg-[#FEF2F2]"
                @click="openRejectKycModal(userDetail)"
              >
                Reject KYC
              </button>
              <button
                v-if="userDetail.salaryAccount"
                type="button"
                class="rounded-[8px] bg-[#33A7F5] px-4 py-2 text-[12px] font-medium text-white hover:bg-[#1E95E6]"
                @click="openPayInConfirm(userDetail)"
              >
                Pay Salary
              </button>
            </div>
          </div>

          <!-- 4 Soft Ice-Blue KPI Cards (Exact Figma Headings & Subheadings) -->
          <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <button type="button" :class="kpiCardClass" @click="userDetailTab = 'wallets'">
              <div class="flex items-center justify-between text-[12px] text-[#374151]">
                <span>Active Wallet</span><ChevronRight class="h-3.5 w-3.5 text-[#6B7280]" />
              </div>
              <p class="mt-4 text-[24px] font-semibold text-[#111827]">{{ userDetail.wallets.length }}</p>
              <p class="mt-1.5 text-[11px] text-[#8E95A2]">Cumulative balance: {{ formatNgnDecimal(userWalletTotalMinor) }}</p>
            </button>
            <button type="button" :class="kpiCardClass" @click="userDetailTab = 'beneficiaries'">
              <div class="flex items-center justify-between text-[12px] text-[#374151]">
                <span>Saved Beneficiaries</span><ChevronRight class="h-3.5 w-3.5 text-[#6B7280]" />
              </div>
              <p class="mt-4 text-[24px] font-semibold text-[#111827]">{{ userDetail.beneficiaries.length }}</p>
              <p class="mt-1.5 text-[11px] text-[#8E95A2]">Across {{ beneficiaryCategoryCount }} categories</p>
            </button>
            <button type="button" :class="kpiCardClass" @click="userDetailTab = 'splits'">
              <div class="flex items-center justify-between text-[12px] text-[#374151]">
                <span>Active Split Rule</span><ChevronRight class="h-3.5 w-3.5 text-[#6B7280]" />
              </div>
              <p class="mt-4 text-[24px] font-semibold text-[#111827]">{{ activeUserRulesCount }}</p>
              <p class="mt-1.5 text-[11px] text-[#8E95A2]">&nbsp;</p>
            </button>
            <button type="button" :class="kpiCardClass" @click="userDetailTab = 'profile'">
              <div class="flex items-center justify-between text-[12px] text-[#374151]">
                <span>Expected Salary Date</span><ChevronRight class="h-3.5 w-3.5 text-[#6B7280]" />
              </div>
              <p class="mt-4 text-[22px] font-semibold text-[#111827]">25th of month</p>
              <p class="mt-1.5 text-[11px] text-[#8E95A2]">&nbsp;</p>
            </button>
          </div>

          <!-- Soft Gray Pill Sub-Navbar (Exact Figma: Transactions | Split | Wallets | Beneficiary | Profile & Verification) -->
          <div class="overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div class="inline-flex min-w-max items-center gap-1 rounded-[10px] bg-[#F5F6F8] p-1">
              <button
                v-for="sub in userDetailTabs"
                :key="sub.id"
                type="button"
                class="whitespace-nowrap rounded-[8px] px-3.5 py-1.5 text-[12px] transition-colors cursor-pointer"
                :class="
                  userDetailTab === sub.id
                    ? 'bg-[#E8EAEE] font-semibold text-[#111827]'
                    : 'font-normal text-[#8E95A2] hover:text-[#111827]'
                "
                @click="userDetailTab = sub.id"
              >
                {{ sub.label }}
              </button>
            </div>
          </div>

          <!-- Sub-tab: Transactions (Financial Activity — Exact Figma) -->
          <div v-if="userDetailTab === 'transactions'" class="rounded-[18px] border border-[#F0F2F5] bg-[#FAFAFB] p-3">
            <div class="rounded-[14px] border border-[#EFEFEF] bg-white p-5">
              <div class="flex flex-wrap items-center justify-between gap-3 pb-4">
                <h3 class="text-[14px] font-medium text-[#111827]">Financial Activity</h3>
                <div class="flex flex-wrap items-center gap-2.5">
                  <div class="relative w-full sm:w-48">
                    <Search class="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
                    <input v-model="userTxSearch" type="text" placeholder="Search" :class="searchInputClass" @input="userTxPage = 1" />
                  </div>
                  <div class="flex items-center gap-1 rounded-[8px] border border-[#EAECF0] bg-[#F9FAFB] p-0.5 text-[11px]">
                    <button
                      v-for="tf in userTxTypeFilters"
                      :key="tf.value"
                      type="button"
                      class="rounded-[6px] px-2.5 py-1 font-medium"
                      :class="userTxTypeFilter === tf.value ? 'bg-white text-[#111827] shadow-sm' : 'text-[#667085] hover:text-[#111827]'"
                      @click="userTxTypeFilter = tf.value; userTxPage = 1"
                    >
                      {{ tf.label }}
                    </button>
                  </div>
                </div>
              </div>
              <div class="overflow-x-auto">
                <table class="w-full text-left text-[12px]">
                  <thead>
                    <tr class="border-b border-[#F2F4F7] text-[11px] text-[#8E95A2]">
                      <th class="pb-2.5 pr-4 font-normal">Reference</th>
                      <th class="pb-2.5 pr-4 font-normal">Destination</th>
                      <th class="pb-2.5 pr-4 font-normal">Category</th>
                      <th class="pb-2.5 pr-4 font-normal">Date</th>
                      <th class="pb-2.5 pr-4 font-normal">Status</th>
                      <th class="pb-2.5 text-right font-normal">Amount</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-[#F5F6F8]">
                    <tr v-for="tx in pagedSelectedUserLedger" :key="tx.id" class="cursor-pointer hover:bg-[#F9FAFB]" @click="selectedTx = tx">
                      <td class="py-3 pr-4 text-[11px] text-[#374151]">{{ tx.reference }}</td>
                      <td class="py-3 pr-4 font-medium text-[#111827]">{{ tx.destinationLabel }}</td>
                      <td class="py-3 pr-4">
                        <span class="rounded-[6px] border border-[#EAECF0] bg-[#FAFAFA] px-2 py-0.5 text-[11px] text-[#4B5563]">
                          {{ txTypeLabel(tx.type) }}
                        </span>
                      </td>
                      <td class="whitespace-nowrap py-3 pr-4 text-[#4B5563]">{{ formatDateTime(tx.createdAt) }}</td>
                      <td class="py-3 pr-4">
                        <span class="inline-flex rounded-[6px] px-2 py-0.5 text-[11px] font-medium" :class="txStatusBadge(tx.status)">{{ txStatusLabel(tx.status) }}</span>
                      </td>
                      <td class="py-3 text-right">
                        <div class="inline-flex items-center gap-2">
                          <span class="font-medium" :class="txAmountClass(tx.type)">{{ formatSignedAmount(tx) }}</span>
                          <ChevronRight class="h-3.5 w-3.5 text-[#9CA3AF]" />
                        </div>
                      </td>
                    </tr>
                    <tr v-if="pagedSelectedUserLedger.length === 0">
                      <td colspan="6" class="py-8 text-center text-[#8E95A2]">No transactions for this user yet.</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div class="mt-4 flex items-center justify-between border-t border-[#F2F4F7] pt-3.5 text-[11px] text-[#8E95A2]">
                <span>Showing {{ pagedSelectedUserLedger.length }} of {{ filteredSelectedUserLedger.length }} activity entries</span>
                <div class="flex items-center gap-1.5">
                  <button type="button" :class="pagerButtonClass" :disabled="userTxPage <= 1" @click="userTxPage--">
                    <ChevronLeft class="h-3.5 w-3.5" />
                  </button>
                  <span class="flex h-6 w-6 items-center justify-center rounded-full bg-[#111827] text-[11px] font-semibold text-white">{{ userTxPage }}</span>
                  <span>/ {{ totalUserTxPages }}</span>
                  <button type="button" :class="pagerButtonClass" :disabled="userTxPage >= totalUserTxPages" @click="userTxPage++">
                    <ChevronRight class="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- Sub-tab: Split (All Split Rules — Exact Figma) -->
          <div v-else-if="userDetailTab === 'splits'" class="rounded-[18px] border border-[#F0F2F5] bg-[#FAFAFB] p-3">
            <div class="rounded-[14px] border border-[#EFEFEF] bg-white p-5">
              <div class="flex flex-wrap items-center justify-between gap-3 pb-4">
                <h3 class="text-[14px] font-medium text-[#111827]">All Split Rules</h3>
                <div class="flex flex-wrap items-center gap-2.5">
                  <div class="relative w-full sm:w-48">
                    <Search class="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
                    <input v-model="userSplitSearch" type="text" placeholder="Search" :class="searchInputClass" />
                  </div>
                  <div class="flex items-center gap-1 rounded-[8px] border border-[#EAECF0] bg-[#F9FAFB] p-0.5 text-[11px]">
                    <button
                      v-for="sf in activePausedFilters"
                      :key="sf.value"
                      type="button"
                      class="rounded-[6px] px-2.5 py-1 font-medium"
                      :class="userSplitStatusFilter === sf.value ? 'bg-white text-[#111827] shadow-sm' : 'text-[#667085] hover:text-[#111827]'"
                      @click="userSplitStatusFilter = sf.value"
                    >
                      {{ sf.label }}
                    </button>
                  </div>
                </div>
              </div>
              <div class="overflow-x-auto">
                <table class="w-full text-left text-[12px]">
                  <thead>
                    <tr class="border-b border-[#F2F4F7] text-[11px] text-[#8E95A2]">
                      <th class="pb-2.5 pr-4 font-normal">Rule Name</th>
                      <th class="pb-2.5 pr-4 font-normal">Destination</th>
                      <th class="pb-2.5 pr-4 font-normal">Method</th>
                      <th class="pb-2.5 pr-4 font-normal">Priority</th>
                      <th class="pb-2.5 text-right font-normal">Status</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-[#F5F6F8]">
                    <tr v-for="rule in filteredUserSplitRules" :key="rule.id">
                      <td class="py-3 pr-4 font-medium text-[#111827]">{{ rule.name }}</td>
                      <td class="py-3 pr-4 text-[#4B5563]">{{ rule.destinationType }}</td>
                      <td class="py-3 pr-4 font-medium text-[#111827]">{{ formatAllocation(rule) }}</td>
                      <td class="py-3 pr-4 text-[#4B5563]">#{{ rule.priority }}</td>
                      <td class="py-3 text-right">
                        <span
                          class="inline-flex rounded-[6px] px-2 py-0.5 text-[11px] font-medium"
                          :class="rule.isActive ? 'bg-[#ECFDF3] text-[#15803D]' : 'bg-[#F3F4F6] text-[#6B7280]'"
                        >
                          {{ rule.isActive ? "Active" : "Paused" }}
                        </span>
                      </td>
                    </tr>
                    <tr v-if="filteredUserSplitRules.length === 0">
                      <td colspan="5" class="py-8 text-center text-[#8E95A2]">No split rules match your filter.</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div class="mt-4 border-t border-[#F2F4F7] pt-3.5 text-[11px] text-[#8E95A2]">
                Showing {{ filteredUserSplitRules.length }} of {{ userDetail.splitRules.length }} activity entries
              </div>
            </div>
          </div>

          <div v-else-if="userDetailTab === 'wallets'" class="rounded-[18px] border border-[#F0F2F5] bg-[#FAFAFB] p-4 space-y-4">
            <!-- Pastel Gradient Wallet Cards (3-per-row slideable carousel) -->
            <div v-if="userDetail.wallets.length > 0" class="space-y-3">
              <div v-if="userDetail.wallets.length > 3" class="flex items-center justify-between">
                <p class="text-[12px] text-[#667085]">
                  Showing 3 per view · {{ userDetail.wallets.length }} wallets total
                </p>
                <div class="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Scroll wallets left"
                    class="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#EAECF0] bg-white text-[#475467] hover:bg-[#F9FAFB] cursor-pointer"
                    @click="scrollAdminWalletCarousel(-1)"
                  >
                    <ChevronLeft class="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Scroll wallets right"
                    class="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#EAECF0] bg-white text-[#475467] hover:bg-[#F9FAFB] cursor-pointer"
                    @click="scrollAdminWalletCarousel(1)"
                  >
                    <ChevronRight class="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div
                ref="adminWalletCarouselRef"
                class="flex gap-4 overflow-x-auto scroll-smooth snap-x snap-mandatory pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                <button
                  v-for="(w, idx) in userDetail.wallets"
                  :key="w.id"
                  type="button"
                  class="flex w-full shrink-0 snap-start flex-col justify-between rounded-[16px] border p-5 text-left transition sm:w-[calc((100%-16px)/2)] lg:w-[calc((100%-32px)/3)]"
                  :class="[
                    walletTheme(idx).card,
                    selectedWalletFilter === w.name ? 'ring-2 ring-[#111827]/20' : 'hover:shadow-sm',
                  ]"
                  @click="toggleWalletFilter(w.name)"
                >
                <div class="flex items-start justify-between gap-3">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <span
                      class="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-white"
                      :class="walletTheme(idx).iconBg"
                    >
                      <Wallet class="h-4 w-4" />
                    </span>
                    <div class="min-w-0">
                      <p class="truncate text-[13px] font-semibold text-[#111827]">{{ w.name }}</p>
                      <p class="truncate text-[11px] text-[#667085]">{{ w.category }}</p>
                    </div>
                  </div>
                  <span class="shrink-0 text-[18px] font-bold tracking-tight text-[#111827]">
                    {{ formatNaira(w.balanceMinor) }}
                  </span>
                </div>

                <!-- Target & % ABOVE the striped dark progress bar with circular silver thumb (Exact Figma) -->
                <div class="mt-5">
                  <div class="mb-2 flex items-center justify-between text-[11px]">
                    <span class="text-[#667085]">
                      {{ w.targetAmountMinor ? `Target: ${formatNaira(w.targetAmountMinor)}` : "Target: —" }}
                    </span>
                    <span class="font-semibold text-[#111827]">{{ walletProgress(w) }}%</span>
                  </div>
                  <div class="relative h-2.5 w-full rounded-full bg-black/[0.08]">
                    <div
                      class="h-full rounded-full transition-all"
                      :style="{
                        width: `${Math.max(walletProgress(w), 6)}%`,
                        backgroundImage:
                          'repeating-linear-gradient(-45deg, #111827 0px, #111827 4px, #27272a 4px, #27272a 8px)',
                      }"
                    />
                    <span
                      class="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#9CA3AF] shadow-xs"
                      :style="{
                        left: `${Math.min(96, Math.max(walletProgress(w), 6))}%`,
                        background: 'linear-gradient(135deg, #ffffff 0%, #d1d5db 50%, #9ca3af 100%)',
                      }"
                    />
                  </div>
                  <p class="mt-4 text-center text-[11px] text-[#8E95A2]">
                    Created: {{ formatShortDate(userDetail.createdAt) }}
                  </p>
                </div>
                </button>
              </div>
            </div>
            <div v-else class="rounded-[14px] border border-[#EFEFEF] bg-white p-8 text-center text-[13px] text-[#8E95A2]">
              No wallets created yet.
            </div>

            <!-- All Wallet Activity Table (Exact Figma Manage Users > Wallets) -->
            <div class="rounded-[14px] border border-[#EFEFEF] bg-white p-5">
              <div class="flex flex-wrap items-center justify-between gap-3 pb-4">
                <div class="flex items-center gap-2">
                  <h3 class="text-[14px] font-medium text-[#111827]">All Wallet Activity</h3>
                  <button
                    v-if="selectedWalletFilter"
                    type="button"
                    class="rounded-full bg-[#EFF8FF] px-2.5 py-0.5 text-[11px] font-medium text-[#33A7F5] hover:bg-[#E0F2FE]"
                    @click="selectedWalletFilter = null; walletActivityPage = 1"
                  >
                    {{ selectedWalletFilter }} ×
                  </button>
                </div>
                <div class="flex flex-wrap items-center gap-2.5">
                  <div class="relative w-full sm:w-48">
                    <Search class="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
                    <input
                      v-model="walletActivitySearch"
                      type="text"
                      placeholder="Search"
                      :class="searchInputClass"
                      @input="walletActivityPage = 1"
                    />
                  </div>
                  <div class="flex items-center gap-1 rounded-[8px] border border-[#EAECF0] bg-[#F9FAFB] p-0.5 text-[11px]">
                    <button
                      v-for="sf in walletStatusFilters"
                      :key="sf.value"
                      type="button"
                      class="rounded-[6px] px-2.5 py-1 font-medium"
                      :class="walletStatusFilter === sf.value ? 'bg-white text-[#111827] shadow-sm' : 'text-[#667085] hover:text-[#111827]'"
                      @click="walletStatusFilter = sf.value; walletActivityPage = 1"
                    >
                      {{ sf.label }}
                    </button>
                  </div>
                </div>
              </div>

              <div class="overflow-x-auto">
                <table class="w-full text-left text-[12px]">
                  <thead>
                    <tr class="border-b border-[#F2F4F7] text-[11px] text-[#8E95A2]">
                      <th class="pb-2.5 pr-4 font-normal">Reference</th>
                      <th class="pb-2.5 pr-4 font-normal">Destination</th>
                      <th class="pb-2.5 pr-4 font-normal">Category</th>
                      <th class="pb-2.5 pr-4 font-normal">Date</th>
                      <th class="pb-2.5 pr-4 font-normal">Status</th>
                      <th class="pb-2.5 text-right font-normal">Amount</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-[#F5F6F8]">
                    <tr
                      v-for="tx in pagedUserWalletActivity"
                      :key="tx.id"
                      class="cursor-pointer hover:bg-[#F9FAFB]"
                      @click="selectedTx = tx"
                    >
                      <td class="py-3 pr-4 text-[11px] text-[#374151]">{{ tx.reference }}</td>
                      <td class="py-3 pr-4 font-medium text-[#111827]">{{ tx.destinationLabel }}</td>
                      <td class="py-3 pr-4">
                        <span class="rounded-[6px] border border-[#EAECF0] bg-[#FAFAFA] px-2 py-0.5 text-[11px] text-[#4B5563]">
                          {{ txTypeLabel(tx.type) }}
                        </span>
                      </td>
                      <td class="whitespace-nowrap py-3 pr-4 text-[#4B5563]">{{ formatDateTime(tx.createdAt) }}</td>
                      <td class="py-3 pr-4">
                        <span class="inline-flex rounded-[6px] px-2 py-0.5 text-[11px] font-medium" :class="txStatusBadge(tx.status)">
                          {{ txStatusLabel(tx.status) }}
                        </span>
                      </td>
                      <td class="py-3 text-right">
                        <div class="inline-flex items-center gap-2">
                          <span class="font-medium" :class="txAmountClass(tx.type)">{{ formatSignedAmount(tx) }}</span>
                          <ChevronRight class="h-3.5 w-3.5 text-[#9CA3AF]" />
                        </div>
                      </td>
                    </tr>
                    <tr v-if="pagedUserWalletActivity.length === 0">
                      <td colspan="6" class="py-8 text-center text-[#8E95A2]">No wallet activity recorded yet.</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div class="mt-4 flex items-center justify-between border-t border-[#F2F4F7] pt-3.5 text-[11px] text-[#8E95A2]">
                <span>Showing {{ pagedUserWalletActivity.length }} of {{ filteredUserWalletActivity.length }} activity entries</span>
                <div class="flex items-center gap-1.5">
                  <button type="button" :class="pagerButtonClass" :disabled="walletActivityPage <= 1" @click="walletActivityPage--">
                    <ChevronLeft class="h-3.5 w-3.5" />
                  </button>
                  <span class="flex h-6 w-6 items-center justify-center rounded-full bg-[#111827] text-[11px] font-semibold text-white">
                    {{ walletActivityPage }}
                  </span>
                  <span>/ {{ totalWalletActivityPages }}</span>
                  <button type="button" :class="pagerButtonClass" :disabled="walletActivityPage >= totalWalletActivityPages" @click="walletActivityPage++">
                    <ChevronRight class="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- Sub-tab: Beneficiary (All Beneficiary — Exact Figma) -->
          <div v-else-if="userDetailTab === 'beneficiaries'" class="rounded-[18px] border border-[#F0F2F5] bg-[#FAFAFB] p-3">
            <div class="rounded-[14px] border border-[#EFEFEF] bg-white p-5">
              <div class="flex flex-wrap items-center justify-between gap-3 pb-4">
                <h3 class="text-[14px] font-medium text-[#111827]">All Beneficiary</h3>
                <div class="flex flex-wrap items-center gap-2.5">
                  <div class="relative w-full sm:w-48">
                    <Search class="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
                    <input v-model="userBeneficiarySearch" type="text" placeholder="Search" :class="searchInputClass" />
                  </div>
                  <div class="flex items-center gap-1 rounded-[8px] border border-[#EAECF0] bg-[#F9FAFB] p-0.5 text-[11px]">
                    <button
                      v-for="sf in activePausedFilters"
                      :key="sf.value"
                      type="button"
                      class="rounded-[6px] px-2.5 py-1 font-medium"
                      :class="userBeneficiaryStatusFilter === sf.value ? 'bg-white text-[#111827] shadow-sm' : 'text-[#667085] hover:text-[#111827]'"
                      @click="userBeneficiaryStatusFilter = sf.value"
                    >
                      {{ sf.label }}
                    </button>
                  </div>
                </div>
              </div>
              <div class="overflow-x-auto">
                <table class="w-full text-left text-[12px]">
                  <thead>
                    <tr class="border-b border-[#F2F4F7] text-[11px] text-[#8E95A2]">
                      <th class="pb-2.5 pr-4 font-normal">Recipient / Entity</th>
                      <th class="pb-2.5 pr-4 font-normal">Bank Name</th>
                      <th class="pb-2.5 pr-4 font-normal">Account Number</th>
                      <th class="pb-2.5 pr-4 font-normal">Category</th>
                      <th class="pb-2.5 text-right font-normal">Next split</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-[#F5F6F8]">
                    <tr v-for="b in filteredUserBeneficiaries" :key="b.id">
                      <td class="py-3 pr-4 font-medium text-[#111827]">{{ b.name }}</td>
                      <td class="py-3 pr-4 text-[#4B5563]">{{ b.bankName }}</td>
                      <td class="py-3 pr-4 text-[#4B5563]">{{ maskAccount(b.accountNumber) }}</td>
                      <td class="py-3 pr-4">
                        <span class="rounded-[6px] border border-[#EAECF0] bg-[#FAFAFA] px-2 py-0.5 text-[11px] text-[#4B5563]">
                          {{ b.category }}
                        </span>
                      </td>
                      <td class="py-3 text-right font-medium text-[#111827]">25th of month</td>
                    </tr>
                    <tr v-if="filteredUserBeneficiaries.length === 0">
                      <td colspan="5" class="py-8 text-center text-[#8E95A2]">No beneficiaries match your filter.</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div class="mt-4 border-t border-[#F2F4F7] pt-3.5 text-[11px] text-[#8E95A2]">
                Showing {{ filteredUserBeneficiaries.length }} of {{ userDetail.beneficiaries.length }} activity entries
              </div>
            </div>
          </div>

          <div v-else class="grid gap-4 lg:grid-cols-[320px_1fr]">
            <div class="space-y-4">
              <div class="rounded-[14px] border border-[#EFEFEF] bg-white p-5">
                <p class="text-[12px] text-[#8E95A2]">Account Details</p>
                <p class="mt-2 text-[22px] font-semibold tracking-tight">{{ userDetail.salaryAccount?.accountNumber || "Not provisioned" }}</p>
                <div class="mt-3 space-y-1.5 text-[12px] text-[#4B5563]">
                  <p><span class="text-[#8E95A2]">Bank:</span> {{ userDetail.salaryAccount?.bankName || "—" }}</p>
                  <p><span class="text-[#8E95A2]">Account Name:</span> {{ userDetail.salaryAccount?.accountName || "—" }}</p>
                  <p><span class="text-[#8E95A2]">Status:</span> {{ userDetail.salaryAccount?.status || "—" }}</p>
                </div>
              </div>
              <div class="rounded-[14px] border border-[#EFEFEF] bg-white p-5">
                <p class="text-[12px] text-[#8E95A2]">Other Details</p>
                <div class="mt-3 space-y-2 text-[12px]">
                  <p><span class="text-[#8E95A2]">Phone:</span> {{ userDetail.phone || "—" }}</p>
                  <p><span class="text-[#8E95A2]">Email Verified:</span> {{ userDetail.emailVerified ? "Yes" : "No" }}</p>
                  <p><span class="text-[#8E95A2]">Role:</span> {{ userDetail.role }}</p>
                </div>
              </div>
            </div>
            <div class="rounded-[14px] border border-[#EFEFEF] bg-white p-5">
              <p class="text-[14px] font-medium">KYC Verification Checklist</p>
              <div class="mt-4 divide-y divide-[#F2F4F7] text-[12px]">
                <div v-for="check in kycChecklist" :key="check.title" class="flex items-center justify-between py-3">
                  <div>
                    <p class="font-medium">{{ check.title }}</p>
                    <p class="text-[11px] text-[#8E95A2]">{{ check.subtitle }}</p>
                  </div>
                  <span class="rounded-[6px] px-2 py-0.5 text-[11px] font-medium" :class="kycBadgeClass(check.status)">{{ kycLabel(check.status) }}</span>
                </div>
              </div>
            </div>
          </div>
        </template>
      </section>

      <!-- SETTINGS -->
      <section v-else-if="activeTab === 'settings'" class="space-y-6">
        <div>
          <h1 class="text-[22px] font-semibold tracking-tight">Setting</h1>
          <p class="mt-1 text-[12px] text-[#8E95A2]">
            <button type="button" class="text-[#33A7F5] hover:underline" @click="goToTab('overview')">Dashboard</button>
            <span class="mx-1.5 text-[#CBD5E1]">/</span><span>Setting</span>
          </p>
        </div>

        <div class="rounded-[18px] border border-[#F0F2F5] bg-white p-5">
          <div class="grid gap-5 lg:grid-cols-[280px_1fr]">
            <div class="flex flex-col self-start rounded-[14px] border border-[#E5F2FE] bg-gradient-to-br from-[#F0F8FF] to-[#F7FBFF] p-5">
              <div class="flex items-center gap-3">
                <div class="flex h-12 w-12 items-center justify-center rounded-full bg-[#111827] text-[15px] font-semibold text-white">{{ adminInitials }}</div>
                <div class="min-w-0">
                  <p class="truncate text-[15px] font-semibold text-[#111827]">{{ adminFullName }}</p>
                  <p class="text-[12px] text-[#8E95A2]">Super Admin</p>
                </div>
              </div>
              <div class="mt-6 space-y-3 border-t border-[#E5F0FA] pt-4 text-[12px]">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[#8E95A2]">Email ID</span>
                  <span class="truncate font-medium text-[#111827]">{{ auth.user?.email }}</span>
                </div>
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[#8E95A2]">Joined</span>
                  <span class="font-medium text-[#111827]">{{ formatIsoDate(auth.user?.createdAt) }}</span>
                </div>
              </div>
              <button
                type="button"
                class="mt-6 w-full rounded-[8px] border border-[#33A7F5] bg-white py-2.5 text-[13px] font-medium text-[#33A7F5] hover:bg-[#EFF8FF]"
                @click="handleAdminLogout"
              >
                Sign Out
              </button>
            </div>

            <div class="space-y-4 rounded-[16px] border border-[#F0F2F5] bg-[#FAFAFB] p-4">
              <form class="rounded-[14px] border border-[#F0F2F5] bg-white" @submit.prevent="saveAdminProfile">
                <h2 class="border-b border-[#F0F2F5] px-5 py-3.5 text-[14px] font-medium">Personal details</h2>
                <div class="grid gap-4 p-5 sm:grid-cols-2">
                  <label class="block">
                    <span :class="labelClass">First name</span>
                    <input v-model="profileForm.firstName" type="text" required :class="fieldClass" />
                  </label>
                  <label class="block">
                    <span :class="labelClass">Last name</span>
                    <input v-model="profileForm.lastName" type="text" required :class="fieldClass" />
                  </label>
                  <label class="block">
                    <span :class="labelClass">Email Address</span>
                    <input :value="auth.user?.email" type="email" disabled :class="[fieldClass, 'bg-[#F9FAFB] text-[#6B7280]']" />
                  </label>
                  <label class="block">
                    <span :class="labelClass">Phone number</span>
                    <input v-model="profileForm.phoneNumber" type="tel" placeholder="+234 800 000 0000" :class="fieldClass" />
                  </label>
                  <div class="sm:col-span-2">
                    <button type="submit" :disabled="savingProfile" :class="outlineButtonClass">
                      {{ savingProfile ? "Saving..." : "Save changes" }}
                    </button>
                  </div>
                </div>
              </form>

              <form class="rounded-[14px] border border-[#EAECF0] bg-white" @submit.prevent="changeAdminPassword">
                <h2 class="border-b border-[#F0F2F5] px-5 py-3.5 text-[14px] font-medium">Security</h2>
                <div class="space-y-4 p-5">
                  <div>
                    <p class="text-[13px] font-medium">Password</p>
                    <p class="text-[11px] text-[#8E95A2]">Update your administrator password</p>
                  </div>
                  <label class="block">
                    <span :class="labelClass">Current Password</span>
                    <input v-model="passwordForm.currentPassword" type="password" required placeholder="Enter current password" :class="fieldClass" />
                  </label>
                  <div class="grid gap-4 sm:grid-cols-2">
                    <label class="block">
                      <span :class="labelClass">New Password</span>
                      <input v-model="passwordForm.newPassword" type="password" required minlength="8" placeholder="Enter new password" :class="fieldClass" />
                    </label>
                    <label class="block">
                      <span :class="labelClass">Confirm New Password</span>
                      <input v-model="passwordForm.confirmPassword" type="password" required minlength="8" placeholder="Re-enter new password" :class="fieldClass" />
                    </label>
                  </div>
                  <button type="submit" :disabled="changingPassword" :class="outlineButtonClass">
                    {{ changingPassword ? "Updating..." : "Change password" }}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </section>

      <!-- FULL LEDGER (from "View Full Ledger") -->
      <section v-else-if="activeTab === 'ledger'" class="space-y-6">
        <div>
          <h1 class="text-[22px] font-semibold tracking-tight">Full Ledger</h1>
          <p class="mt-1 text-[12px] text-[#8E95A2]">
            <button type="button" class="hover:underline" @click="goToTab('overview')">Overview</button>
            <span class="mx-1">/</span><span class="text-[#33A7F5]">Full Ledger</span>
          </p>
        </div>

        <div v-if="failedPayouts.length > 0" class="rounded-[14px] border border-[#FECACA] bg-[#FEF2F2] p-5">
          <h2 class="text-[14px] font-semibold text-[#991B1B]">Failed Payouts Queue ({{ failedPayouts.length }})</h2>
          <p class="text-[12px] text-[#B91C1C]">Retry failed split disbursements directly from the admin portal.</p>
          <div class="mt-3 space-y-2">
            <div
              v-for="item in failedPayouts"
              :key="item.id"
              class="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#FECACA] bg-white px-4 py-3 text-[12px]"
            >
              <div>
                <p class="font-medium">{{ item.userName }} → {{ item.ruleName }} ({{ item.destinationType }})</p>
                <p class="text-[11px] text-[#8E95A2]">
                  {{ formatNaira(item.requestedAmountMinor) }} · {{ item.failureReason || "Transfer failed" }} · {{ item.retryCount }} retries
                </p>
              </div>
              <button
                type="button"
                :disabled="retryingId === item.id"
                class="rounded-[8px] bg-[#111827] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#1F2937] disabled:opacity-50"
                @click="handleRetryFailedPayout(item.id)"
              >
                {{ retryingId === item.id ? "Retrying..." : "Retry Payout" }}
              </button>
            </div>
          </div>
        </div>

        <div class="rounded-[16px] border border-[#EFEFEF] bg-white p-5">
          <div class="flex flex-wrap items-center justify-between gap-3 pb-4">
            <h2 class="text-[14px] font-medium">All Platform Transactions</h2>
            <div class="relative w-full sm:w-64">
              <Search class="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
              <input v-model="ledgerSearch" type="text" placeholder="Search reference or user" :class="searchInputClass" @input="ledgerPage = 1" />
            </div>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-[12px]">
              <thead>
                <tr class="border-b border-[#F2F4F7] text-[11px] text-[#8E95A2]">
                  <th class="pb-3 pr-4 font-normal">Employee</th>
                  <th class="pb-3 pr-4 font-normal">Reference</th>
                  <th class="pb-3 pr-4 font-normal">Type</th>
                  <th class="pb-3 pr-4 font-normal">Date</th>
                  <th class="pb-3 pr-4 font-normal">Status</th>
                  <th class="pb-3 text-right font-normal">Amount</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#F5F6F8]">
                <tr v-for="tx in pagedLedger" :key="tx.id" class="cursor-pointer hover:bg-[#F9FAFB]" @click="selectedTx = tx">
                  <td class="py-3 pr-4">
                    <p class="font-medium">{{ tx.userName }}</p>
                    <p class="text-[11px] text-[#8E95A2]">{{ tx.userEmail }}</p>
                  </td>
                  <td class="py-3 pr-4 text-[11px] text-[#4B5563]">{{ shortRef(tx.reference) }}</td>
                  <td class="py-3 pr-4 text-[#4B5563]">{{ txTypeLabel(tx.type) }}</td>
                  <td class="py-3 pr-4 text-[#4B5563]">{{ formatShortDate(tx.createdAt) }}</td>
                  <td class="py-3 pr-4">
                    <span class="inline-flex rounded-[6px] px-2 py-0.5 text-[11px] font-medium" :class="txStatusBadge(tx.status)">{{ txStatusLabel(tx.status) }}</span>
                  </td>
                  <td class="py-3 text-right font-medium text-[#33A7F5]">{{ formatNaira(tx.amountMinor) }}</td>
                </tr>
                <tr v-if="pagedLedger.length === 0">
                  <td colspan="6" class="py-10 text-center text-[#8E95A2]">No ledger entries match your search.</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="mt-4 flex items-center justify-between border-t border-[#F2F4F7] pt-3.5 text-[11px] text-[#8E95A2]">
            <span>Showing {{ pagedLedger.length }} of {{ filteredLedger.length }} entries</span>
            <div class="flex items-center gap-1.5">
              <button type="button" :class="pagerButtonClass" :disabled="ledgerPage <= 1" @click="ledgerPage--">
                <ChevronLeft class="h-3.5 w-3.5" />
              </button>
              <span class="flex h-6 w-6 items-center justify-center rounded-full bg-[#111827] text-[11px] font-semibold text-white">{{ ledgerPage }}</span>
              <span>/ {{ totalLedgerPages }}</span>
              <button type="button" :class="pagerButtonClass" :disabled="ledgerPage >= totalLedgerPages" @click="ledgerPage++">
                <ChevronRight class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>

    <!-- Quick search -->
    <div
      v-if="showQuickSearch"
      class="fixed inset-0 z-50 flex items-start justify-center bg-black/35 px-4 pt-24"
      @click.self="showQuickSearch = false"
    >
      <div class="w-full max-w-lg rounded-[16px] bg-white p-4 shadow-2xl">
        <div class="relative">
          <Search class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
          <input
            v-model="quickSearchQuery"
            type="text"
            autofocus
            placeholder="Jump to employee by name or email"
            class="w-full rounded-[10px] border border-[#EAECF0] py-2.5 pl-10 pr-4 text-[13px] focus:border-[#33A7F5] focus:outline-none"
          />
        </div>
        <div class="mt-3 max-h-72 divide-y divide-[#F2F4F7] overflow-y-auto">
          <button
            v-for="u in quickSearchUsers"
            :key="u.id"
            type="button"
            class="flex w-full items-center justify-between px-3 py-2.5 text-left text-[12px] hover:bg-[#F9FAFB]"
            @click="showQuickSearch = false; openUserDetail(u.id)"
          >
            <div>
              <p class="font-medium">{{ u.firstName }} {{ u.lastName }}</p>
              <p class="text-[11px] text-[#8E95A2]">{{ u.email }}</p>
            </div>
            <ChevronRight class="h-3.5 w-3.5 text-[#33A7F5]" />
          </button>
          <p v-if="quickSearchUsers.length === 0" class="py-6 text-center text-[12px] text-[#8E95A2]">No matching employees.</p>
        </div>
      </div>
    </div>

    <!-- Pay salary confirmation -->
    <div v-if="payInTarget" class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4" @click.self="payInTarget = null">
      <div class="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-[16px] bg-white p-6 shadow-2xl">
        <h3 class="text-[16px] font-semibold">Confirm Test Salary Pay-In</h3>
        <p class="mt-1.5 text-[13px] text-[#667085]">
          Credit a sandbox salary to <strong>{{ payInTarget.firstName }} {{ payInTarget.lastName }}</strong>
          ({{ payInTarget.salaryAccount?.accountNumber }}). Active split rules run automatically.
        </p>
        <label class="mt-4 block">
          <span :class="labelClass">Amount (NGN)</span>
          <input v-model.number="payInAmountNaira" type="number" min="1000" step="1000" :class="fieldClass" />
        </label>
        <div class="mt-6 flex justify-end gap-2.5">
          <button type="button" class="rounded-[8px] border border-[#EAECF0] px-4 py-2 text-[13px] font-medium text-[#374151]" @click="payInTarget = null">
            Cancel
          </button>
          <button
            type="button"
            :disabled="payingSalary || payInAmountNaira <= 0"
            class="rounded-[8px] bg-[#33A7F5] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#1E95E6] disabled:opacity-50"
            @click="confirmPaySalary"
          >
            {{ payingSalary ? "Sending..." : `Send ${formatNaira(payInAmountNaira * 100)}` }}
          </button>
        </div>
      </div>
    </div>

    <!-- Reject KYC -->
    <div v-if="rejectKycTarget" class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4" @click.self="rejectKycTarget = null">
      <div class="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-[16px] bg-white p-6 shadow-2xl">
        <h3 class="text-[16px] font-semibold">Reject KYC Verification</h3>
        <p class="mt-1 text-[13px] text-[#667085]">
          Provide a compliance reason for rejecting {{ rejectKycTarget.firstName }} {{ rejectKycTarget.lastName }}.
        </p>
        <textarea
          v-model="rejectKycReason"
          rows="3"
          placeholder="e.g. BVN name mismatch or unclear liveness photo"
          class="mt-4 w-full rounded-[10px] border border-[#E5E7EB] p-3 text-[13px] focus:border-[#33A7F5] focus:outline-none"
        />
        <div class="mt-5 flex justify-end gap-2.5">
          <button type="button" class="rounded-[8px] border border-[#EAECF0] px-4 py-2 text-[13px] font-medium text-[#374151]" @click="rejectKycTarget = null">
            Cancel
          </button>
          <button type="button" class="rounded-[8px] bg-[#DC2626] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#B91C1C]" @click="submitRejectKyc">
            Confirm Rejection
          </button>
        </div>
      </div>
    </div>

    <!-- Transaction details -->
    <div v-if="selectedTx" class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4" @click.self="selectedTx = null">
      <div class="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-[16px] bg-white p-6 shadow-2xl">
        <div class="flex items-center justify-between">
          <h3 class="text-[16px] font-semibold">Transaction Details</h3>
          <button type="button" class="text-[13px] text-[#8E95A2] hover:text-[#111827]" @click="selectedTx = null">Close</button>
        </div>
        <dl class="mt-4 space-y-3 text-[13px]">
          <div v-for="row in selectedTxRows" :key="row.label" class="flex justify-between gap-4 border-b border-[#F2F4F7] pb-2 last:border-0">
            <dt class="text-[#8E95A2]">{{ row.label }}</dt>
            <dd class="text-right font-medium text-[#111827]">{{ row.value }}</dd>
          </div>
        </dl>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import type { KycStatus } from "@paysplit/shared";
import {
  ArrowDownLeft,
  Bell,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  LogOut,
  Search,
  Settings,
  Wallet,
} from "lucide-vue-next";
import BrandLogo from "@/components/BrandLogo.vue";
import { useAuthStore } from "@/stores/auth.store";
import {
  activityApi,
  type AdminFailedPayoutDto,
  type AdminOverviewDto,
  type AdminTransactionDto,
  type AdminUserDetailDto,
  type AdminUserDto,
} from "@/lib/activity.api";
import { authApi } from "@/lib/auth.api";

type AdminTab = "overview" | "users" | "settings" | "ledger";
type NavTabId = Exclude<AdminTab, "ledger">;
type UserDetailSubTab = "transactions" | "splits" | "wallets" | "beneficiaries" | "profile";
type KycFilter = "ALL" | "APPROVED" | "PENDING" | "REJECTED";
type AdminPerson = AdminUserDto | AdminUserDetailDto;
type SplitRuleRow = AdminUserDetailDto["splitRules"][number];
type WalletRow = AdminUserDetailDto["wallets"][number];

interface KycDecisionInput {
  userId: string;
  status: Extract<KycStatus, "APPROVED" | "REJECTED">;
  reason?: string;
}

const PAGE_SIZE = 8;
const RECENT_LIMIT = 7;

const kpiCardClass =
  "flex flex-col justify-between rounded-[14px] border border-[#E6F3FD] bg-gradient-to-b from-[#EAF6FF] to-[#F8FCFF] p-5 text-left transition hover:border-[#BAE0FD]";
const searchInputClass =
  "w-full rounded-[8px] border border-[#EAECF0] bg-white py-1.5 pl-8 pr-3 text-[12px] text-[#111827] placeholder-[#9CA3AF] focus:border-[#33A7F5] focus:outline-none";
const iconButtonClass =
  "inline-flex h-7 w-7 items-center justify-center rounded-full text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]";
const pagerButtonClass =
  "flex h-6 w-6 items-center justify-center rounded-full border border-[#EAECF0] text-[#374151] disabled:opacity-40";
const labelClass = "mb-1.5 block text-[12px] font-medium text-[#374151]";
const fieldClass =
  "w-full rounded-[8px] border border-[#E5E7EB] px-3.5 py-2.5 text-[13px] text-[#111827] placeholder-[#9CA3AF] focus:border-[#33A7F5] focus:outline-none";
const outlineButtonClass =
  "rounded-[8px] border border-[#33A7F5] bg-white px-4 py-2 text-[12px] font-medium text-[#33A7F5] hover:bg-[#EFF8FF] disabled:opacity-50";

const navTabs: { id: NavTabId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "users", label: "Manage Users" },
  { id: "settings", label: "Settings" },
];

const userDetailTabs: { id: UserDetailSubTab; label: string }[] = [
  { id: "transactions", label: "Transactions" },
  { id: "splits", label: "Split" },
  { id: "wallets", label: "Wallets" },
  { id: "beneficiaries", label: "Beneficiary" },
  { id: "profile", label: "Profile & Verification" },
];

const kycFilters: { label: string; value: KycFilter }[] = [
  { label: "All", value: "ALL" },
  { label: "Verified", value: "APPROVED" },
  { label: "Pending", value: "PENDING" },
  { label: "Rejected", value: "REJECTED" },
];

const VALID_ADMIN_TABS: AdminTab[] = ["overview", "users", "settings", "ledger"];
const VALID_SUB_TABS: UserDetailSubTab[] = ["transactions", "splits", "wallets", "beneficiaries", "profile"];

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

function parseAdminTab(raw: unknown): AdminTab {
  return typeof raw === "string" && VALID_ADMIN_TABS.includes(raw as AdminTab) ? (raw as AdminTab) : "overview";
}
function parseSubTab(raw: unknown): UserDetailSubTab {
  return typeof raw === "string" && VALID_SUB_TABS.includes(raw as UserDetailSubTab)
    ? (raw as UserDetailSubTab)
    : "transactions";
}

const activeTab = ref<AdminTab>(parseAdminTab(route.query.tab));
const selectedUserId = ref<string | null>(typeof route.query.user === "string" && route.query.user ? route.query.user : null);
const userDetail = ref<AdminUserDetailDto | null>(null);
const loadingUserDetail = ref(false);
const userDetailTab = ref<UserDetailSubTab>(parseSubTab(route.query.sub));

watch([activeTab, selectedUserId, userDetailTab], ([tab, uid, sub]) => {
  const nextQuery: Record<string, string> = {};
  if (tab !== "overview") nextQuery.tab = tab;
  if (tab === "users" && uid) {
    nextQuery.user = uid;
    if (sub !== "transactions") nextQuery.sub = sub;
  }
  const current = route.query;
  const same =
    (current.tab ?? undefined) === nextQuery.tab &&
    (current.user ?? undefined) === nextQuery.user &&
    (current.sub ?? undefined) === nextQuery.sub;
  if (!same) {
    void router.replace({ query: nextQuery });
  }
});

const overview = ref<AdminOverviewDto | null>(null);
const users = ref<AdminUserDto[]>([]);
const ledger = ref<AdminTransactionDto[]>([]);
const failedPayouts = ref<AdminFailedPayoutDto[]>([]);
const feedback = ref<{ type: "success" | "error"; text: string } | null>(null);

const showProfileMenu = ref(false);
const showAlertsPopover = ref(false);
const showQuickSearch = ref(false);
const quickSearchQuery = ref("");

const recentUserSearch = ref("");
const recentPaymentSearch = ref("");
const userSearch = ref("");
const kycFilter = ref<KycFilter>("ALL");
const usersPage = ref(1);
const ledgerSearch = ref("");
const ledgerPage = ref(1);

const payInTarget = ref<AdminPerson | null>(null);
const payInAmountNaira = ref(500000);
const payingSalary = ref(false);
const rejectKycTarget = ref<AdminPerson | null>(null);
const rejectKycReason = ref("");
const selectedTx = ref<AdminTransactionDto | null>(null);
const retryingId = ref<string | null>(null);

const profileForm = reactive({
  firstName: auth.user?.firstName ?? "",
  lastName: auth.user?.lastName ?? "",
  phoneNumber: auth.user?.phoneNumber ?? "",
});
const savingProfile = ref(false);
const passwordForm = reactive({ currentPassword: "", newPassword: "", confirmPassword: "" });
const changingPassword = ref(false);

const greeting = computed(() => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
});
const todayWeekday = computed(() => new Date().toLocaleDateString("en-US", { weekday: "long" }));
const todayDate = computed(() => {
  const now = new Date();
  const month = now.toLocaleDateString("en-US", { month: "long" });
  return `${month} ${ordinal(now.getDate())}, ${now.getFullYear()}`;
});

const adminFullName = computed(() => `${auth.user?.firstName ?? "PaySplit"} ${auth.user?.lastName ?? "Admin"}`.trim());
const adminInitials = computed(
  () => `${auth.user?.firstName?.[0] ?? "A"}${auth.user?.lastName?.[0] ?? "D"}`.toUpperCase()
);

const totalUsersCount = computed(() => overview.value?.totalUsers ?? users.value.length);
const verifiedUsersCount = computed(
  () => overview.value?.kycApprovedUsers ?? users.value.filter((u) => u.kycStatus === "APPROVED").length
);
const pendingKycCount = computed(() => users.value.filter((u) => isPendingKyc(u.kycStatus)).length);
const verificationRate = computed(() =>
  totalUsersCount.value ? Math.round((verifiedUsersCount.value / totalUsersCount.value) * 100) : 0
);
const salaryPayments = computed(() => ledger.value.filter((tx) => tx.type === "SALARY_IN"));
const totalSalaryPaidMinor = computed(
  () => overview.value?.totalSalaryVolumeMinor ?? salaryPayments.value.reduce((sum, tx) => sum + tx.amountMinor, 0)
);
interface AdminNotificationItem {
  id: string;
  kind: "KYC" | "PAYOUT" | "SALARY";
  title: string;
  body: string;
  badge: string;
  badgeClass: string;
  createdAt: string;
  userId?: string;
  payoutId?: string;
  tx?: AdminTransactionDto;
}

const alertFilter = ref<"ALL" | "KYC" | "PAYOUT">("ALL");
const readAlertIds = ref<Set<string>>(new Set());

const adminNotifications = computed<AdminNotificationItem[]>(() => {
  const kycAlerts: AdminNotificationItem[] = users.value
    .filter((u) => isPendingKyc(u.kycStatus))
    .map((u) => ({
      id: `kyc:${u.id}`,
      kind: "KYC",
      title: `KYC Review Pending — ${u.firstName} ${u.lastName}`,
      body: `${u.email} (${countryLabel(u.countryCode)}) is awaiting identity verification approval.`,
      badge: kycLabel(u.kycStatus),
      badgeClass: "bg-[#FEF3C7] text-[#B45309]",
      createdAt: u.createdAt,
      userId: u.id,
    }));

  const payoutAlerts: AdminNotificationItem[] = failedPayouts.value.map((p) => ({
    id: `payout:${p.id}`,
    kind: "PAYOUT",
    title: `Failed Payout — ${p.userName}`,
    body: `${p.ruleName} (${formatNaira(p.requestedAmountMinor)}) failed: ${p.failureReason}`,
    badge: "Failed",
    badgeClass: "bg-[#FEE2E2] text-[#B91C1C]",
    createdAt: p.createdAt,
    payoutId: p.id,
  }));

  const salaryAlerts: AdminNotificationItem[] = salaryPayments.value.slice(0, 4).map((tx) => ({
    id: `salary:${tx.id}`,
    kind: "SALARY",
    title: `Salary Disbursed — ${tx.userName}`,
    body: `${formatNaira(tx.amountMinor)} credited to ${tx.destinationLabel} (${tx.reference}).`,
    badge: "Salary",
    badgeClass: "bg-[#ECFDF3] text-[#15803D]",
    createdAt: tx.createdAt,
    tx,
  }));

  return [...payoutAlerts, ...kycAlerts, ...salaryAlerts];
});

const alertFilterTabs = computed(() => [
  { label: "All", value: "ALL" as const, count: adminNotifications.value.length },
  { label: "KYC", value: "KYC" as const, count: pendingKycCount.value },
  { label: "Payouts", value: "PAYOUT" as const, count: failedPayouts.value.length },
]);

const filteredAdminNotifications = computed(() =>
  alertFilter.value === "ALL"
    ? adminNotifications.value
    : adminNotifications.value.filter((item) => item.kind === alertFilter.value)
);

const unreadNotificationsCount = computed(
  () => adminNotifications.value.filter((item) => !readAlertIds.value.has(item.id)).length
);

const alertBadgeCount = computed(() => unreadNotificationsCount.value);

function markAlertRead(id: string) {
  const next = new Set(readAlertIds.value);
  next.add(id);
  readAlertIds.value = next;
}

function markAllAlertsRead() {
  readAlertIds.value = new Set(adminNotifications.value.map((item) => item.id));
}

async function openKycReviewFromAlert(alertId: string, userId: string) {
  markAlertRead(alertId);
  showAlertsPopover.value = false;
  await openUserDetail(userId);
  userDetailTab.value = "profile";
}

async function approveKycFromAlert(alertId: string, userId: string) {
  markAlertRead(alertId);
  await handleKycDecision({ userId, status: "APPROVED" });
}

async function retryPayoutFromAlert(alertId: string, payoutId: string) {
  markAlertRead(alertId);
  await handleRetryFailedPayout(payoutId);
}

function openLedgerFromAlert(alertId: string) {
  markAlertRead(alertId);
  showAlertsPopover.value = false;
  goToTab("ledger");
}

function openTxFromAlert(alertId: string, tx: AdminTransactionDto) {
  markAlertRead(alertId);
  showAlertsPopover.value = false;
  selectedTx.value = tx;
}

const filteredRecentUsers = computed(() => searchUsers(users.value, recentUserSearch.value).slice(0, RECENT_LIMIT));
const filteredRecentPayments = computed(() =>
  searchTransactions(salaryPayments.value, recentPaymentSearch.value).slice(0, RECENT_LIMIT)
);

const filteredUsers = computed(() =>
  searchUsers(users.value, userSearch.value).filter((u) => matchesKycFilter(u.kycStatus, kycFilter.value))
);
const totalUsersPages = computed(() => pageCount(filteredUsers.value.length));
const pagedUsers = computed(() => paginate(filteredUsers.value, usersPage.value));

const filteredLedger = computed(() => searchTransactions(ledger.value, ledgerSearch.value));
const totalLedgerPages = computed(() => pageCount(filteredLedger.value.length));
const pagedLedger = computed(() => paginate(filteredLedger.value, ledgerPage.value));

const quickSearchUsers = computed(() => searchUsers(users.value, quickSearchQuery.value).slice(0, 6));

const selectedUserLedger = computed(() =>
  userDetail.value ? ledger.value.filter((tx) => tx.userEmail === userDetail.value?.email) : []
);

const walletStatusFilters = [
  { label: "All", value: "ALL" },
  { label: "Money in", value: "IN" },
  { label: "Money out", value: "OUT" },
] as const;

const userTxTypeFilters = [
  { label: "All", value: "ALL" },
  { label: "Wallet", value: "WALLET" },
  { label: "Beneficiary", value: "BENEFICIARY" },
] as const;

const activePausedFilters = [
  { label: "All", value: "ALL" },
  { label: "Active", value: "ACTIVE" },
  { label: "Paused", value: "PAUSED" },
] as const;

const userTxSearch = ref("");
const userTxTypeFilter = ref<"ALL" | "WALLET" | "BENEFICIARY">("ALL");
const userTxPage = ref(1);

const userSplitSearch = ref("");
const userSplitStatusFilter = ref<"ALL" | "ACTIVE" | "PAUSED">("ALL");

const userBeneficiarySearch = ref("");
const userBeneficiaryStatusFilter = ref<"ALL" | "ACTIVE" | "PAUSED">("ALL");

const selectedWalletFilter = ref<string | null>(null);
const walletActivitySearch = ref("");
const walletStatusFilter = ref<"ALL" | "IN" | "OUT">("ALL");
const walletActivityPage = ref(1);

const filteredSelectedUserLedger = computed(() => {
  const byType =
    userTxTypeFilter.value === "ALL"
      ? selectedUserLedger.value
      : userTxTypeFilter.value === "WALLET"
        ? selectedUserLedger.value.filter((tx) => tx.type === "WALLET_ALLOCATION" || tx.type === "WALLET_TO_SALARY")
        : selectedUserLedger.value.filter((tx) => tx.type === "BENEFICIARY_TRANSFER");
  return searchTransactions(byType, userTxSearch.value);
});
const totalUserTxPages = computed(() => pageCount(filteredSelectedUserLedger.value.length));
const pagedSelectedUserLedger = computed(() => paginate(filteredSelectedUserLedger.value, userTxPage.value));

const filteredUserSplitRules = computed(() => {
  const list = userDetail.value?.splitRules ?? [];
  const q = userSplitSearch.value.trim().toLowerCase();
  return list.filter((r) => {
    const matchStatus =
      userSplitStatusFilter.value === "ALL" ||
      (userSplitStatusFilter.value === "ACTIVE" ? r.isActive : !r.isActive);
    const matchQ = !q || `${r.name} ${r.destinationType}`.toLowerCase().includes(q);
    return matchStatus && matchQ;
  });
});

const filteredUserBeneficiaries = computed(() => {
  const list = userDetail.value?.beneficiaries ?? [];
  const q = userBeneficiarySearch.value.trim().toLowerCase();
  return list.filter((b) => {
    const matchStatus =
      userBeneficiaryStatusFilter.value === "ALL" ||
      (userBeneficiaryStatusFilter.value === "ACTIVE" ? b.isActive : !b.isActive);
    const matchQ = !q || `${b.name} ${b.bankName} ${b.category}`.toLowerCase().includes(q);
    return matchStatus && matchQ;
  });
});

const beneficiaryCategoryCount = computed(() => {
  const cats = new Set((userDetail.value?.beneficiaries ?? []).map((b) => b.category));
  return cats.size || 1;
});

const filteredUserWalletActivity = computed(() => {
  const walletTxs = selectedUserLedger.value.filter(
    (tx) => tx.type === "WALLET_ALLOCATION" || tx.type === "WALLET_TO_SALARY" || tx.type === "SALARY_IN"
  );
  const byWallet = selectedWalletFilter.value
    ? walletTxs.filter(
        (tx) =>
          tx.destinationLabel.toLowerCase().includes(selectedWalletFilter.value!.toLowerCase()) ||
          tx.sourceLabel.toLowerCase().includes(selectedWalletFilter.value!.toLowerCase())
      )
    : walletTxs;
  const byFlow =
    walletStatusFilter.value === "ALL"
      ? byWallet
      : walletStatusFilter.value === "IN"
        ? byWallet.filter((tx) => tx.type === "SALARY_IN" || tx.type === "WALLET_ALLOCATION")
        : byWallet.filter((tx) => tx.type === "WALLET_TO_SALARY");
  return searchTransactions(byFlow, walletActivitySearch.value);
});

function formatIsoDate(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toISOString().slice(0, 10);
}

function formatDateTime(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  const datePart = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const timePart = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return `${datePart} | ${timePart}`;
}

function formatNgnDecimal(minor: number) {
  return `NGN ${(minor / 100).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function txAmountClass(type: string) {
  if (type === "SALARY_IN") return "text-[#15803D]";
  if (type === "BENEFICIARY_TRANSFER") return "text-[#DC2626]";
  return "text-[#33A7F5]";
}

function formatSignedAmount(tx: AdminTransactionDto) {
  const formatted = formatNaira(tx.amountMinor);
  return tx.type === "SALARY_IN" ? formatted : `-${formatted}`;
}

const totalWalletActivityPages = computed(() => pageCount(filteredUserWalletActivity.value.length));
const pagedUserWalletActivity = computed(() =>
  paginate(filteredUserWalletActivity.value, walletActivityPage.value)
);

const WALLET_THEMES = [
  {
    card: "border-[#D1FADF] bg-gradient-to-br from-[#ECFDF3] via-[#F5FEF8] to-white",
    iconBg: "bg-[#16A34A]",
  },
  {
    card: "border-[#FDEAD7] bg-gradient-to-br from-[#FFF4ED] via-[#FFF9F5] to-white",
    iconBg: "bg-[#F97316]",
  },
  {
    card: "border-[#EBE9FE] bg-gradient-to-br from-[#F4F3FF] via-[#F9F8FF] to-white",
    iconBg: "bg-[#7C3AED]",
  },
  {
    card: "border-[#D1E9FF] bg-gradient-to-br from-[#EFF8FF] via-[#F6FBFF] to-white",
    iconBg: "bg-[#33A7F5]",
  },
] as const;

function walletTheme(index: number) {
  return WALLET_THEMES[index % WALLET_THEMES.length]!;
}

function toggleWalletFilter(name: string) {
  selectedWalletFilter.value = selectedWalletFilter.value === name ? null : name;
  walletActivityPage.value = 1;
}
const userWalletTotalMinor = computed(
  () => userDetail.value?.wallets.reduce((sum, w) => sum + w.balanceMinor, 0) ?? 0
);
const adminWalletCarouselRef = ref<HTMLElement | null>(null);
function scrollAdminWalletCarousel(direction: -1 | 1) {
  const el = adminWalletCarouselRef.value;
  if (!el) return;
  el.scrollBy({ left: direction * Math.max(el.clientWidth * 0.85, 280), behavior: "smooth" });
}
const activeUserRulesCount = computed(() => userDetail.value?.splitRules.filter((r) => r.isActive).length ?? 0);
const kycChecklist = computed(() => {
  const status: KycStatus = userDetail.value?.kycStatus ?? "NOT_STARTED";
  return [
    { title: "BVN / NIN Verification", subtitle: "Nigerian identity lookup", status },
    { title: "Biometric Selfie & Liveness", subtitle: "Face match against ID record", status },
  ];
});

const selectedTxRows = computed(() => {
  const tx = selectedTx.value;
  if (!tx) return [];
  return [
    { label: "Employee", value: tx.userName },
    { label: "Email", value: tx.userEmail },
    { label: "Reference", value: tx.reference },
    { label: "Type", value: txTypeLabel(tx.type) },
    { label: "Source", value: tx.sourceLabel },
    { label: "Destination", value: tx.destinationLabel },
    { label: "Status", value: txStatusLabel(tx.status) },
    { label: "Amount", value: formatNaira(tx.amountMinor) },
    { label: "Fee", value: formatNaira(tx.feeMinor) },
    { label: "Date", value: formatShortDate(tx.createdAt) },
  ];
});

function isNavActive(tabId: NavTabId) {
  return activeTab.value === tabId || (tabId === "overview" && activeTab.value === "ledger");
}

function goToTab(tab: AdminTab) {
  activeTab.value = tab;
  if (tab !== "users") closeUserDetail();
}

function openUsersFiltered(filter: KycFilter) {
  showAlertsPopover.value = false;
  kycFilter.value = filter;
  usersPage.value = 1;
  goToTab("users");
  closeUserDetail();
}

function toggleAlerts() {
  showAlertsPopover.value = !showAlertsPopover.value;
  showProfileMenu.value = false;
}

function toggleProfileMenu() {
  showProfileMenu.value = !showProfileMenu.value;
  showAlertsPopover.value = false;
}

async function openUserDetail(userId: string) {
  activeTab.value = "users";
  selectedUserId.value = userId;
  userDetailTab.value = "transactions";
  loadingUserDetail.value = true;
  try {
    userDetail.value = (await activityApi.adminUserDetail(userId)).user;
  } catch (err) {
    showError(err, "Failed to load user details.");
    closeUserDetail();
  } finally {
    loadingUserDetail.value = false;
  }
}

function closeUserDetail() {
  selectedUserId.value = null;
  userDetail.value = null;
}

async function loadAdminData() {
  try {
    const [ov, uRes, tRes, fRes] = await Promise.all([
      activityApi.adminOverview(),
      activityApi.adminUsers(),
      activityApi.adminTransactions(),
      activityApi.adminFailedPayouts(),
    ]);
    overview.value = ov.overview;
    users.value = uRes.users;
    ledger.value = tRes.transactions;
    failedPayouts.value = fRes.failedPayouts;
  } catch (err) {
    showError(err, "Failed to load admin data.");
  }
}

async function refreshAfterAction(userId: string) {
  await loadAdminData();
  if (selectedUserId.value === userId) await openUserDetail(userId);
}

async function handleKycDecision({ userId, status, reason }: KycDecisionInput) {
  try {
    await activityApi.adminKycOverride(userId, status, reason);
    feedback.value = {
      type: "success",
      text: status === "APPROVED" ? "KYC verified and approved." : "KYC rejected with compliance note.",
    };
    await refreshAfterAction(userId);
  } catch (err) {
    showError(err, "KYC update failed.");
  }
}

function openRejectKycModal(target: AdminPerson) {
  rejectKycTarget.value = target;
  rejectKycReason.value = "";
}

async function submitRejectKyc() {
  if (!rejectKycTarget.value) return;
  const userId = rejectKycTarget.value.id;
  const reason = rejectKycReason.value.trim() || "Compliance verification failed";
  rejectKycTarget.value = null;
  await handleKycDecision({ userId, status: "REJECTED", reason });
}

function openPayInConfirm(target: AdminPerson) {
  payInTarget.value = target;
  payInAmountNaira.value = 500000;
}

async function confirmPaySalary() {
  const target = payInTarget.value;
  if (!target) return;
  payingSalary.value = true;
  try {
    const amountMinor = Math.round(payInAmountNaira.value * 100);
    await activityApi.adminTestPayin({ userId: target.id, amountMinor, triggerAutoSplit: true });
    feedback.value = {
      type: "success",
      text: `Sent ${formatNaira(amountMinor)} to ${target.firstName} ${target.lastName}.`,
    };
    payInTarget.value = null;
    await refreshAfterAction(target.id);
  } catch (err) {
    showError(err, "Salary pay-in failed.");
  } finally {
    payingSalary.value = false;
  }
}

async function handleRetryFailedPayout(itemId: string) {
  retryingId.value = itemId;
  try {
    await activityApi.adminRetryFailedPayout(itemId);
    feedback.value = { type: "success", text: "Payout retry initiated." };
    await loadAdminData();
  } catch (err) {
    showError(err, "Failed to retry payout.");
  } finally {
    retryingId.value = null;
  }
}

async function saveAdminProfile() {
  savingProfile.value = true;
  try {
    const res = await authApi.updateProfile({
      firstName: profileForm.firstName.trim(),
      lastName: profileForm.lastName.trim(),
      phoneNumber: profileForm.phoneNumber.trim() || undefined,
    });
    auth.setUser(res.user);
    feedback.value = { type: "success", text: "Admin profile updated." };
  } catch (err) {
    showError(err, "Could not update profile.");
  } finally {
    savingProfile.value = false;
  }
}

async function changeAdminPassword() {
  if (passwordForm.newPassword !== passwordForm.confirmPassword) {
    feedback.value = { type: "error", text: "New passwords do not match." };
    return;
  }
  changingPassword.value = true;
  try {
    await authApi.changePassword({ ...passwordForm });
    Object.assign(passwordForm, { currentPassword: "", newPassword: "", confirmPassword: "" });
    feedback.value = { type: "success", text: "Admin password updated." };
  } catch (err) {
    showError(err, "Could not change password.");
  } finally {
    changingPassword.value = false;
  }
}

async function handleAdminLogout() {
  showProfileMenu.value = false;
  await auth.logout();
  await router.replace("/admin/login");
}

function showError(err: unknown, fallback: string) {
  feedback.value = { type: "error", text: err instanceof Error ? err.message : fallback };
}

function searchUsers(list: AdminUserDto[], query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter((u) => `${u.firstName} ${u.lastName} ${u.email}`.toLowerCase().includes(q));
}

function searchTransactions(list: AdminTransactionDto[], query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter((tx) => `${tx.reference} ${tx.userName} ${tx.userEmail}`.toLowerCase().includes(q));
}

function isPendingKyc(status: KycStatus) {
  return status !== "APPROVED" && status !== "REJECTED";
}

function matchesKycFilter(status: KycStatus, filter: KycFilter) {
  if (filter === "ALL") return true;
  if (filter === "PENDING") return isPendingKyc(status);
  return status === filter;
}

function pageCount(total: number) {
  return Math.max(1, Math.ceil(total / PAGE_SIZE));
}

function paginate<T>(list: T[], page: number) {
  const start = (page - 1) * PAGE_SIZE;
  return list.slice(start, start + PAGE_SIZE);
}

function walletProgress(w: WalletRow) {
  if (!w.targetAmountMinor) return 0;
  return Math.min(100, Math.round((w.balanceMinor / w.targetAmountMinor) * 100));
}

function formatAllocation(rule: SplitRuleRow) {
  return rule.allocationType === "PERCENTAGE" ? `${rule.allocationValue}%` : formatNaira(rule.allocationValue);
}

function formatNaira(minor: number) {
  return `₦${Math.round(minor / 100).toLocaleString("en-NG")}`;
}

function formatShortDate(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function ordinal(n: number) {
  const suffix = n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th";
  return `${n}${suffix}`;
}

function shortRef(reference: string) {
  return reference.length > 14 ? `pay-${reference.slice(-8).toLowerCase()}` : reference;
}

function maskAccount(accountNumber: string) {
  return accountNumber.length > 4 ? `•••• ${accountNumber.slice(-4)}` : accountNumber;
}

function kycLabel(status: KycStatus) {
  if (status === "APPROVED") return "Verified";
  if (status === "REJECTED") return "Rejected";
  return "Pending";
}

function kycStateLabel(status: KycStatus) {
  if (status === "APPROVED") return "Active";
  return kycLabel(status);
}

function kycBadgeClass(status: KycStatus) {
  if (status === "APPROVED") return "bg-[#ECFDF3] text-[#15803D]";
  if (status === "REJECTED") return "bg-[#FEF2F2] text-[#B91C1C]";
  return "bg-[#FFFBEB] text-[#B45309]";
}

function kycTextClass(status: KycStatus) {
  if (status === "APPROVED") return "text-[#15803D]";
  if (status === "REJECTED") return "text-[#B91C1C]";
  return "text-[#B45309]";
}

function countryLabel(code?: string | null) {
  if (!code || code === "NG") return "Nigeria";
  return code;
}

function txTypeLabel(type: string) {
  return type
    .toLowerCase()
    .split("_")
    .map((w) => w[0]?.toUpperCase() + w.slice(1))
    .join(" ");
}

function txStatusLabel(status: string) {
  if (status === "SUCCESS") return "Completed";
  if (status === "FAILED") return "Failed";
  if (status === "REVERSED") return "Reversed";
  return "Pending";
}

function txStatusBadge(status: string) {
  if (status === "SUCCESS") return "bg-[#ECFDF3] text-[#15803D]";
  if (status === "FAILED") return "bg-[#FEF2F2] text-[#B91C1C]";
  return "bg-[#FFFBEB] text-[#B45309]";
}

onMounted(() => {
  void loadAdminData();
  if (activeTab.value === "users" && selectedUserId.value) {
    const initialSub = userDetailTab.value;
    void openUserDetail(selectedUserId.value).then(() => {
      userDetailTab.value = initialSub;
    });
  }
});
</script>
