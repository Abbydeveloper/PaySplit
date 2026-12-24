<script setup lang="ts">
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import {
  Activity,
  Briefcase,
  Check,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Loader2,
  Plane,
  Wallet,
  X,
} from "lucide-vue-next";
import { computed, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import AppShell from "@/components/AppShell.vue";
import { accountsApi } from "@/lib/accounts.api";
import { ApiError } from "@/lib/api";
import { authApi } from "@/lib/auth.api";
import { useAuthStore } from "@/stores/auth.store";

type NotificationChannel = "push" | "sms" | "email";

interface ChannelToggles {
  salaryDeposit: boolean;
  splitCompleted: boolean;
  payoutIssue: boolean;
  securityAlert: boolean;
}

const DEFAULT_CHANNELS: Record<NotificationChannel, ChannelToggles> = {
  push: {
    salaryDeposit: true,
    splitCompleted: true,
    payoutIssue: true,
    securityAlert: false,
  },
  sms: {
    salaryDeposit: true,
    splitCompleted: false,
    payoutIssue: true,
    securityAlert: true,
  },
  email: {
    salaryDeposit: true,
    splitCompleted: true,
    payoutIssue: true,
    securityAlert: true,
  },
};

const DIAL_CODES = [
  { code: "+234", country: "NG" },
  { code: "+1", country: "US" },
  { code: "+44", country: "GB" },
  { code: "+233", country: "GH" },
  { code: "+254", country: "KE" },
  { code: "+27", country: "ZA" },
];

const CURRENCIES = [
  { code: "NGN", symbol: "₦" },
  { code: "USD", symbol: "$" },
  { code: "GBP", symbol: "£" },
];

const NOTIFICATION_ITEMS: Array<{ key: keyof ChannelToggles; label: string }> = [
  { key: "salaryDeposit", label: "Salary deposit received into dedicated account" },
  { key: "splitCompleted", label: "Automatic split execution completed" },
  { key: "payoutIssue", label: "Beneficiary transfer failed or requires retry" },
  { key: "securityAlert", label: "Security alerts and new sign-in notifications" },
];

const auth = useAuthStore();
const queryClient = useQueryClient();

const provisionError = ref("");
const provisionMutation = useMutation({
  mutationFn: () => accountsApi.provisionSalaryAccount(),
  onSuccess: async () => {
    provisionError.value = "";
    await queryClient.invalidateQueries({ queryKey: ["salary-account"] });
  },
  onError: (err) => {
    provisionError.value =
      err instanceof Error ? err.message : "Could not provision salary account. Try again.";
  },
});

const salaryQuery = useQuery({
  queryKey: ["salary-account"],
  queryFn: () => accountsApi.getSalaryAccount(),
});

const walletsQuery = useQuery({
  queryKey: ["wallets"],
  queryFn: () => accountsApi.listWallets(),
});

const salaryAccount = computed(() => salaryQuery.data.value?.salaryAccount ?? null);
const wallets = computed(() => (walletsQuery.data.value?.wallets ?? []).slice(0, 3));

const fullName = computed(() => {
  const name = `${auth.user?.firstName ?? ""} ${auth.user?.lastName ?? ""}`.trim();
  return name || "PaySplit User";
});

const initials = computed(() => {
  const f = auth.user?.firstName?.[0] ?? "P";
  const l = auth.user?.lastName?.[0] ?? "S";
  return `${f}${l}`.toUpperCase();
});

const accountTierLabel = computed(() =>
  auth.user?.kycStatus === "APPROVED" ? "Tier 2" : "Tier 1"
);

const accountIdLabel = computed(() => {
  const raw = auth.user?.id ?? "0000000";
  const tail = raw.replace(/[^a-zA-Z0-9]/g, "").slice(-7).toUpperCase();
  return `USER${tail}`;
});

const memberSinceLabel = computed(() => {
  const iso = auth.user?.createdAt;
  if (!iso) return "—";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-US", { month: "long", year: "numeric" });
});

const avatarUrl = computed(() => {
  const val = auth.user?.notificationPrefs?.avatarDataUrl;
  return typeof val === "string" && val.startsWith("data:image/") ? val : null;
});

const passwordUpdatedLabel = computed(() => {
  const raw = auth.user?.notificationPrefs?.passwordUpdatedAt;
  const iso = typeof raw === "string" ? raw : auth.user?.createdAt;
  if (!iso) return "Last updated recently";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "Last updated recently";
  const dd = String(dt.getDate()).padStart(2, "0");
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const yyyy = dt.getFullYear();
  return `Last updated ${dd}.${mm}.${yyyy}`;
});

function parsePhone(rawPhone: string | null | undefined, countryCode: string | null | undefined) {
  const cleaned = (rawPhone ?? "").trim();
  for (const item of DIAL_CODES) {
    if (cleaned.startsWith(item.code)) {
      return { dialCode: item.code, localNumber: cleaned.slice(item.code.length).trim() };
    }
  }
  const byCountry = DIAL_CODES.find((d) => d.country === (countryCode ?? "NG"));
  return {
    dialCode: byCountry?.code ?? "+234",
    localNumber: cleaned.replace(/^0/, ""),
  };
}

function readChannelPrefs(prefs: Record<string, unknown> | undefined) {
  const saved = prefs?.channels as Partial<Record<NotificationChannel, Partial<ChannelToggles>>> | undefined;
  return {
    push: { ...DEFAULT_CHANNELS.push, ...(saved?.push ?? {}) },
    sms: { ...DEFAULT_CHANNELS.sms, ...(saved?.sms ?? {}) },
    email: { ...DEFAULT_CHANNELS.email, ...(saved?.email ?? {}) },
  };
}

// Form state
const firstName = ref("");
const lastName = ref("");
const emailAddress = ref("");
const dialCode = ref("+234");
const localPhone = ref("");
const employer = ref("");
const salaryCurrency = ref("NGN");
const monthlySalary = ref("");
const expectedPayday = ref<number | null>(28);
const activeNotifTab = ref<NotificationChannel>("push");
const channelPrefs = ref<Record<NotificationChannel, ChannelToggles>>(readChannelPrefs(undefined));

const isDirty = ref(false);
const savingProfile = ref(false);
const profileMessage = ref<string | null>(null);
const profileError = ref<string | null>(null);
const uploadingPhoto = ref(false);
const photoInputRef = ref<HTMLInputElement | null>(null);

const copiedAccountId = ref(false);
const copiedNuban = ref(false);
const supportModalOpen = ref(false);

// Password modal state
const passwordModalOpen = ref(false);
const currentPassword = ref("");
const newPassword = ref("");
const confirmNewPassword = ref("");
const showCurrentPw = ref(false);
const showNewPw = ref(false);
const savingPassword = ref(false);
const passwordError = ref<string | null>(null);
const passwordSuccess = ref<string | null>(null);

function hydrateFromUser() {
  const u = auth.user;
  if (!u) return;
  const prefs = u.notificationPrefs ?? {};
  firstName.value = u.firstName ?? "";
  lastName.value = u.lastName ?? "";
  emailAddress.value = u.email ?? "";
  const parsed = parsePhone(u.phoneNumber, u.countryCode);
  dialCode.value = parsed.dialCode;
  localPhone.value = parsed.localNumber;
  employer.value = typeof prefs.employer === "string" ? prefs.employer : "";
  salaryCurrency.value =
    typeof prefs.salaryCurrency === "string" && CURRENCIES.some((c) => c.code === prefs.salaryCurrency)
      ? prefs.salaryCurrency
      : "NGN";
  monthlySalary.value =
    typeof prefs.monthlySalaryAmount === "number" && prefs.monthlySalaryAmount > 0
      ? prefs.monthlySalaryAmount.toLocaleString("en-NG")
      : "";
  expectedPayday.value = u.expectedSalaryDay ?? 28;
  channelPrefs.value = readChannelPrefs(prefs);
  isDirty.value = false;
}

watch(
  () => auth.user,
  () => hydrateFromUser(),
  { immediate: true }
);

function markDirty() {
  isDirty.value = true;
  profileMessage.value = null;
  profileError.value = null;
}

function ordinal(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

const currencySymbol = computed(
  () => CURRENCIES.find((c) => c.code === salaryCurrency.value)?.symbol ?? "₦"
);

function formatNaira(minor: number): string {
  const naira = Math.round(minor / 100);
  return `₦${naira.toLocaleString("en-NG")}`;
}

function formatCategory(cat: string): string {
  return cat
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase());
}

const WALLET_THEMES = [
  {
    bg: "bg-gradient-to-r from-[#E6FCEF] via-[#EEFEF4] to-[#F5FFF9]",
    badge: "bg-[#16A34A]",
    icon: Plane,
  },
  {
    bg: "bg-gradient-to-r from-[#FFECE6] via-[#FFF2EE] to-[#FFF8F6]",
    badge: "bg-[#FF5722]",
    icon: Activity,
  },
  {
    bg: "bg-gradient-to-r from-[#F0E7FF] via-[#F4EEFF] to-[#FAF7FF]",
    badge: "bg-[#8B3DFF]",
    icon: Briefcase,
  },
];

function walletTheme(index: number) {
  return WALLET_THEMES[index % WALLET_THEMES.length]!;
}

async function copyText(value: string, target: "id" | "nuban") {
  if (!value) return;
  await navigator.clipboard.writeText(value);
  if (target === "id") {
    copiedAccountId.value = true;
    setTimeout(() => (copiedAccountId.value = false), 1800);
  } else {
    copiedNuban.value = true;
    setTimeout(() => (copiedNuban.value = false), 1800);
  }
}

async function saveProfile() {
  if (savingProfile.value) return;
  profileError.value = null;
  profileMessage.value = null;

  const digits = localPhone.value.replace(/\D/g, "");
  const fullPhone = digits ? `${dialCode.value}${digits}` : undefined;
  const countryMatch = DIAL_CODES.find((d) => d.code === dialCode.value);
  const parsedSalary = Number(monthlySalary.value.replace(/[^0-9.]/g, ""));

  savingProfile.value = true;
  try {
    const res = await authApi.updateProfile({
      firstName: firstName.value.trim() || undefined,
      lastName: lastName.value.trim() || undefined,
      countryCode: countryMatch?.country ?? auth.user?.countryCode ?? "NG",
      ...(fullPhone ? { phoneNumber: fullPhone } : {}),
      expectedSalaryDay: expectedPayday.value,
      notificationPrefs: {
        employer: employer.value.trim(),
        salaryCurrency: salaryCurrency.value,
        monthlySalaryAmount: Number.isFinite(parsedSalary) && parsedSalary > 0 ? parsedSalary : 0,
        channels: channelPrefs.value,
      },
    });
    auth.setUser(res.user);
    isDirty.value = false;
    profileMessage.value = "Changes saved";
    setTimeout(() => {
      if (profileMessage.value === "Changes saved") profileMessage.value = null;
    }, 2500);
  } catch (err) {
    profileError.value =
      err instanceof ApiError ? err.message : "Could not save profile changes. Please try again.";
  } finally {
    savingProfile.value = false;
  }
}

async function toggleNotification(key: keyof ChannelToggles) {
  const channel = activeNotifTab.value;
  channelPrefs.value[channel][key] = !channelPrefs.value[channel][key];
  try {
    const res = await authApi.updateProfile({
      notificationPrefs: {
        channels: channelPrefs.value,
      },
    });
    auth.setUser(res.user);
  } catch {
    // Revert if request fails
    channelPrefs.value[channel][key] = !channelPrefs.value[channel][key];
  }
}

function triggerPhotoPicker() {
  photoInputRef.value?.click();
}

async function handlePhotoSelected(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file || !file.type.startsWith("image/")) return;

  uploadingPhoto.value = true;
  profileError.value = null;
  try {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const size = 160;
          const canvas = document.createElement("canvas");
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            reject(new Error("Canvas unavailable"));
            return;
          }
          const minDim = Math.min(img.width, img.height);
          const sx = (img.width - minDim) / 2;
          const sy = (img.height - minDim) / 2;
          ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
          resolve(canvas.toDataURL("image/jpeg", 0.85));
        };
        img.onerror = () => reject(new Error("Invalid image"));
        img.src = String(reader.result);
      };
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.readAsDataURL(file);
    });

    const res = await authApi.updateProfile({
      notificationPrefs: { avatarDataUrl: dataUrl },
    });
    auth.setUser(res.user);
  } catch (err) {
    profileError.value =
      err instanceof ApiError ? err.message : "Could not update profile photo. Try a smaller image.";
  } finally {
    uploadingPhoto.value = false;
  }
}

function openPasswordModal() {
  currentPassword.value = "";
  newPassword.value = "";
  confirmNewPassword.value = "";
  passwordError.value = null;
  passwordSuccess.value = null;
  passwordModalOpen.value = true;
}

async function handleChangePassword() {
  if (savingPassword.value) return;
  passwordError.value = null;
  passwordSuccess.value = null;

  if (newPassword.value !== confirmNewPassword.value) {
    passwordError.value = "New passwords do not match.";
    return;
  }

  savingPassword.value = true;
  try {
    const res = await authApi.changePassword({
      currentPassword: currentPassword.value,
      newPassword: newPassword.value,
      confirmPassword: confirmNewPassword.value,
    });
    auth.setUser(res.user);
    passwordSuccess.value = "Password updated successfully.";
    setTimeout(() => {
      passwordModalOpen.value = false;
    }, 900);
  } catch (err) {
    passwordError.value =
      err instanceof ApiError ? err.message : "Could not update password. Check your inputs.";
  } finally {
    savingPassword.value = false;
  }
}
</script>

<template>
  <AppShell>
    <div class="pb-10">
      <!-- Page Title & Breadcrumb -->
      <div class="mb-6">
        <h1 class="text-[24px] leading-[32px] font-semibold tracking-[-0.015em] text-[#101828]">
          Profile &amp; Setting
        </h1>
        <nav aria-label="Breadcrumb" class="mt-1 flex items-center gap-1.5 text-[13px] leading-[18px]">
          <RouterLink to="/dashboard" class="text-[#33A7F5] hover:underline">
            Dashboard
          </RouterLink>
          <span class="text-[#98A2B3]">/</span>
          <span class="text-[#98A2B3]">Profile &amp; Setting</span>
        </nav>
      </div>

      <!-- Two-Column Figma Layout -->
      <div class="grid grid-cols-1 items-start gap-5 lg:grid-cols-[364px_minmax(0,1fr)]">
        <!-- LEFT COLUMN -->
        <aside class="space-y-4 rounded-[24px] border border-[#EBEBEB] bg-white p-3.5">
          <!-- Profile Summary Card (Soft Sky-Blue Surface) -->
          <section class="rounded-[20px] bg-gradient-to-b from-[#EAF6FF] via-[#EFF9FF] to-[#F5FBFF] p-5">
            <div class="flex items-center gap-4">
              <img
                v-if="avatarUrl"
                :src="avatarUrl"
                :alt="fullName"
                class="h-[68px] w-[68px] shrink-0 rounded-full object-cover ring-2 ring-white"
              />
              <div
                v-else
                class="flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-full bg-[#144362] text-[22px] font-semibold text-white ring-2 ring-white"
              >
                {{ initials }}
              </div>
              <div class="min-w-0">
                <h2 class="truncate text-[20px] leading-[26px] font-semibold tracking-[-0.01em] text-[#101828]">
                  {{ fullName }}
                </h2>
                <p class="mt-0.5 text-[13px] leading-[18px] text-[#8E8E93]">
                  {{ accountTierLabel }}
                </p>
              </div>
            </div>

            <div class="my-4 h-px bg-[#DFEEFA]" />

            <dl class="space-y-2.5 text-[13.5px] leading-[20px]">
              <div class="flex items-center justify-between gap-2">
                <dt class="text-[#98A2B3]">Account ID:</dt>
                <dd class="flex items-center gap-1.5 font-medium text-[#101828] tabular-nums">
                  <span>{{ accountIdLabel }}</span>
                  <button
                    type="button"
                    :aria-label="copiedAccountId ? 'Copied account ID' : 'Copy account ID'"
                    class="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#101828] hover:bg-white/70 transition-colors cursor-pointer"
                    @click="copyText(accountIdLabel, 'id')"
                  >
                    <Check v-if="copiedAccountId" class="h-4 w-4 text-[#119C35]" :stroke-width="2.4" />
                    <svg v-else class="h-[17px] w-[17px]" viewBox="0 0 24 24" fill="none">
                      <rect x="8.5" y="3.5" width="12" height="12" rx="3" fill="#101828" />
                      <rect
                        x="3.5"
                        y="8.5"
                        width="12"
                        height="12"
                        rx="3"
                        fill="#101828"
                        stroke="#EFF9FF"
                        stroke-width="1.6"
                      />
                    </svg>
                  </button>
                </dd>
              </div>

              <div class="flex items-center justify-between gap-2">
                <dt class="text-[#98A2B3]">Member since:</dt>
                <dd class="font-medium text-[#101828]">{{ memberSinceLabel }}</dd>
              </div>
            </dl>

            <input
              ref="photoInputRef"
              type="file"
              accept="image/*"
              class="hidden"
              @change="handlePhotoSelected"
            />
            <button
              type="button"
              :disabled="uploadingPhoto"
              class="mt-5 inline-flex h-[48px] w-full items-center justify-center gap-2 rounded-[12px] border border-[#33A7F5] bg-white text-[14px] font-medium text-[#33A7F5] hover:bg-[#33A7F5]/5 disabled:opacity-60 transition-colors cursor-pointer"
              @click="triggerPhotoPicker"
            >
              <Loader2 v-if="uploadingPhoto" class="h-4 w-4 animate-spin" />
              <span>{{ uploadingPhoto ? "Updating photo..." : "Change profile photo" }}</span>
            </button>
          </section>

          <!-- Lower Left Surface: Account Details, Wallets, Here to help -->
          <div class="space-y-5 rounded-[20px] border border-[#F0F2F5] bg-[#F8F9FB] p-4">
            <!-- Account Details -->
            <section>
              <h3 class="mb-3 text-[15px] leading-[22px] font-medium text-[#101828]">
                Account Details
              </h3>
              <div class="rounded-[16px] border border-[#EBEBEB] bg-white p-5">
                <div class="flex items-start justify-between gap-3">
                  <div class="min-w-0">
                    <p class="text-[12px] leading-[16px] text-[#98A2B3]">Account Number:</p>
                    <p
                      v-if="salaryAccount?.accountNumber"
                      class="mt-1 text-[26px] leading-[32px] font-semibold tracking-[-0.015em] text-[#101828] tabular-nums"
                    >
                      {{ salaryAccount.accountNumber }}
                    </p>
                    <div v-else class="mt-1 space-y-1.5">
                      <p class="text-[16px] font-medium text-[#98A2B3]">
                        Not provisioned yet
                      </p>
                      <button
                        v-if="auth.user?.kycStatus === 'APPROVED'"
                        type="button"
                        :disabled="provisionMutation.isPending.value"
                        class="inline-flex items-center gap-1.5 rounded-[8px] bg-[#33A7F5] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#2986C4] disabled:opacity-60 transition-colors cursor-pointer"
                        @click="provisionMutation.mutate()"
                      >
                        <Loader2 v-if="provisionMutation.isPending.value" class="h-3.5 w-3.5 animate-spin" />
                        <span>{{ provisionMutation.isPending.value ? "Provisioning..." : "Provision Account" }}</span>
                      </button>
                      <p v-if="provisionError" class="text-[11px] text-rose-500">
                        {{ provisionError }}
                      </p>
                    </div>
                  </div>

                  <button
                    v-if="salaryAccount?.accountNumber"
                    type="button"
                    :aria-label="copiedNuban ? 'Copied account number' : 'Copy account number'"
                    class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#101828] hover:bg-[#F5F6F8] transition-colors cursor-pointer"
                    @click="copyText(salaryAccount.accountNumber, 'nuban')"
                  >
                    <Check v-if="copiedNuban" class="h-4 w-4 text-[#119C35]" :stroke-width="2.4" />
                    <svg v-else class="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none">
                      <rect x="8.5" y="3.5" width="12" height="12" rx="3" fill="#101828" />
                      <rect
                        x="3.5"
                        y="8.5"
                        width="12"
                        height="12"
                        rx="3"
                        fill="#101828"
                        stroke="white"
                        stroke-width="1.6"
                      />
                    </svg>
                  </button>
                </div>

                <div class="mt-3.5">
                  <p class="text-[12px] leading-[16px] text-[#98A2B3]">Account Name:</p>
                  <p class="mt-0.5 truncate text-[14px] leading-[20px] font-medium text-[#101828]">
                    {{ salaryAccount?.accountName || fullName }}
                  </p>
                </div>

                <div class="mt-3">
                  <p class="text-[12px] leading-[16px] text-[#98A2B3]">Bank Name:</p>
                  <p class="mt-0.5 truncate text-[14px] leading-[20px] font-medium text-[#101828]">
                    {{
                      salaryAccount?.bankName
                        ? `${salaryAccount.bankName} / PaySplit`
                        : "Providus Bank / PaySplit"
                    }}
                  </p>
                </div>
              </div>
            </section>

            <!-- Wallets Stacked Deck -->
            <section>
              <h3 class="mb-3 text-[15px] leading-[22px] font-medium text-[#101828]">
                Wallets
              </h3>

              <div v-if="wallets.length > 0" class="flex flex-col">
                <RouterLink
                  v-for="(wallet, idx) in wallets"
                  :key="wallet.id"
                  :to="`/destinations?wallet=${wallet.id}`"
                  :class="[
                    'group relative flex items-center justify-between gap-3 rounded-[18px] px-4 transition-transform hover:-translate-y-0.5',
                    walletTheme(idx).bg,
                    idx > 0 ? '-mt-2.5' : '',
                    idx < wallets.length - 1 ? 'pt-3.5 pb-6' : 'py-3.5',
                  ]"
                >
                  <div class="flex min-w-0 items-center gap-3">
                    <span
                      :class="[
                        'flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-white shadow-xs',
                        walletTheme(idx).badge,
                      ]"
                    >
                      <component :is="walletTheme(idx).icon" class="h-[18px] w-[18px]" :stroke-width="2" />
                    </span>
                    <div class="min-w-0">
                      <p class="truncate text-[14px] leading-[18px] font-semibold text-[#101828]">
                        {{ wallet.name }}
                      </p>
                      <p class="mt-0.5 truncate text-[12px] leading-[16px] text-[#667085]">
                        {{ formatCategory(wallet.category) }}
                      </p>
                    </div>
                  </div>

                  <div class="flex shrink-0 items-center gap-1.5 text-[#101828]">
                    <span class="text-[14.5px] font-semibold tabular-nums">
                      {{ formatNaira(wallet.balanceMinor) }}
                    </span>
                    <ChevronRight
                      class="h-4 w-4 text-[#101828] transition-transform group-hover:translate-x-0.5"
                      :stroke-width="2"
                    />
                  </div>
                </RouterLink>
              </div>

              <div
                v-else
                class="rounded-[16px] border border-[#EBEBEB] bg-white p-4 text-center"
              >
                <div class="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#EAF6FF] text-[#33A7F5]">
                  <Wallet class="h-4 w-4" />
                </div>
                <p class="text-[13px] text-[#667085]">No savings wallets yet.</p>
                <RouterLink
                  to="/destinations"
                  class="mt-2 inline-flex items-center gap-1 text-[13px] font-medium text-[#33A7F5] hover:underline"
                >
                  Create wallet →
                </RouterLink>
              </div>
            </section>

            <!-- Here to help -->
            <section>
              <h3 class="mb-3 text-[15px] leading-[22px] font-medium text-[#101828]">
                Here to help
              </h3>
              <div class="rounded-[16px] border border-[#EBEBEB] bg-white p-5">
                <p class="text-[13px] leading-[20px] text-[#667085]">
                  Questions about your account? Our support team is available around the clock.
                </p>
                <button
                  type="button"
                  class="mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-[#33A7F5] hover:underline cursor-pointer"
                  @click="supportModalOpen = true"
                >
                  <span>Contact support</span>
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            </section>
          </div>
        </aside>

        <!-- RIGHT COLUMN -->
        <div class="space-y-6 rounded-[24px] border border-[#EBEBEB] bg-[#F8F9FB] p-5">
          <!-- Status Banner (only shown when saving / error / saved) -->
          <div
            v-if="profileError"
            class="rounded-[14px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700"
          >
            {{ profileError }}
          </div>

          <form class="space-y-6" @submit.prevent="saveProfile">
            <!-- Personal details -->
            <section>
              <div class="mb-3 flex items-center justify-between gap-3">
                <h2 class="text-[16px] leading-[24px] font-medium text-[#101828]">
                  Personal details
                </h2>
                <div class="flex items-center gap-2.5">
                  <span
                    v-if="profileMessage"
                    class="inline-flex items-center gap-1 text-[13px] font-medium text-[#119C35]"
                  >
                    <Check class="h-3.5 w-3.5" :stroke-width="2.4" />
                    {{ profileMessage }}
                  </span>
                  <button
                    v-if="isDirty || savingProfile"
                    type="submit"
                    :disabled="savingProfile"
                    class="inline-flex h-[34px] items-center justify-center gap-1.5 rounded-[10px] bg-[#33A7F5] px-4 text-[13px] font-medium text-white hover:bg-[#2986C4] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <Loader2 v-if="savingProfile" class="h-3.5 w-3.5 animate-spin" />
                    <span>{{ savingProfile ? "Saving..." : "Save changes" }}</span>
                  </button>
                </div>
              </div>

              <div class="rounded-[18px] border border-[#EBEBEB] bg-white p-5">
                <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      for="settings-first-name"
                      class="mb-1.5 block text-[13px] leading-[18px] font-medium text-[#344054]"
                    >
                      First name
                    </label>
                    <input
                      id="settings-first-name"
                      v-model="firstName"
                      type="text"
                      placeholder="First name"
                      class="h-[46px] w-full rounded-[12px] border border-[#E4E7EC] bg-white px-3.5 text-[14px] text-[#101828] placeholder:text-[#98A2B3] focus:border-[#33A7F5] focus:outline-none transition-colors"
                      @input="markDirty"
                    />
                  </div>

                  <div>
                    <label
                      for="settings-last-name"
                      class="mb-1.5 block text-[13px] leading-[18px] font-medium text-[#344054]"
                    >
                      Last name
                    </label>
                    <input
                      id="settings-last-name"
                      v-model="lastName"
                      type="text"
                      placeholder="Last name"
                      class="h-[46px] w-full rounded-[12px] border border-[#E4E7EC] bg-white px-3.5 text-[14px] text-[#101828] placeholder:text-[#98A2B3] focus:border-[#33A7F5] focus:outline-none transition-colors"
                      @input="markDirty"
                    />
                  </div>

                  <div>
                    <label
                      for="settings-email"
                      class="mb-1.5 block text-[13px] leading-[18px] font-medium text-[#344054]"
                    >
                      Email address
                    </label>
                    <input
                      id="settings-email"
                      :value="emailAddress"
                      type="email"
                      readonly
                      class="h-[46px] w-full rounded-[12px] border border-[#E4E7EC] bg-[#FAFAFA] px-3.5 text-[14px] text-[#667085] focus:outline-none cursor-default"
                    />
                  </div>

                  <div>
                    <label
                      for="settings-phone"
                      class="mb-1.5 block text-[13px] leading-[18px] font-medium text-[#344054]"
                    >
                      Phone Number
                    </label>
                    <div
                      class="flex h-[46px] w-full overflow-hidden rounded-[12px] border border-[#E4E7EC] bg-white focus-within:border-[#33A7F5] transition-colors"
                    >
                      <div class="relative flex shrink-0 items-center border-r border-[#E4E7EC]">
                        <select
                          v-model="dialCode"
                          aria-label="Country dial code"
                          class="h-full appearance-none bg-transparent pl-3 pr-7 text-[14px] text-[#101828] focus:outline-none cursor-pointer"
                          @change="markDirty"
                        >
                          <option v-for="item in DIAL_CODES" :key="item.code" :value="item.code">
                            {{ item.code }}
                          </option>
                        </select>
                        <ChevronDown
                          class="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[#667085]"
                        />
                      </div>
                      <input
                        id="settings-phone"
                        v-model="localPhone"
                        type="tel"
                        placeholder="801 234 5678"
                        class="min-w-0 flex-1 bg-transparent px-3.5 text-[14px] text-[#101828] placeholder:text-[#98A2B3] focus:outline-none"
                        @input="markDirty"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <!-- Salary Income Source -->
            <section>
              <h2 class="mb-3 text-[16px] leading-[24px] font-medium text-[#101828]">
                Salary Income Source
              </h2>

              <div class="space-y-4 rounded-[18px] border border-[#EBEBEB] bg-white p-5">
                <div>
                  <label
                    for="settings-employer"
                    class="mb-1.5 block text-[13px] leading-[18px] font-medium text-[#344054]"
                  >
                    Employer
                  </label>
                  <input
                    id="settings-employer"
                    v-model="employer"
                    type="text"
                    placeholder="e.g. Talent Nation"
                    class="h-[46px] w-full rounded-[12px] border border-[#E4E7EC] bg-white px-3.5 text-[14px] text-[#101828] placeholder:text-[#98A2B3] focus:border-[#33A7F5] focus:outline-none transition-colors"
                    @input="markDirty"
                  />
                </div>

                <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      for="settings-salary"
                      class="mb-1.5 block text-[13px] leading-[18px] font-medium text-[#344054]"
                    >
                      Monthly Salary Amount
                    </label>
                    <div
                      class="flex h-[46px] w-full overflow-hidden rounded-[12px] border border-[#E4E7EC] bg-white focus-within:border-[#33A7F5] transition-colors"
                    >
                      <div class="relative flex shrink-0 items-center border-r border-[#E4E7EC]">
                        <select
                          v-model="salaryCurrency"
                          aria-label="Salary currency"
                          class="h-full appearance-none bg-transparent pl-3.5 pr-7 text-[14px] text-[#101828] focus:outline-none cursor-pointer"
                          @change="markDirty"
                        >
                          <option v-for="c in CURRENCIES" :key="c.code" :value="c.code">
                            {{ c.code }}
                          </option>
                        </select>
                        <ChevronDown
                          class="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[#667085]"
                        />
                      </div>
                      <div class="flex min-w-0 flex-1 items-center px-3.5">
                        <span class="mr-1 text-[14px] text-[#98A2B3]">{{ currencySymbol }}</span>
                        <input
                          id="settings-salary"
                          v-model="monthlySalary"
                          type="text"
                          inputmode="numeric"
                          placeholder="850,000"
                          class="w-full min-w-0 bg-transparent text-[14px] text-[#101828] placeholder:text-[#98A2B3] focus:outline-none tabular-nums"
                          @input="markDirty"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label
                      for="settings-payday"
                      class="mb-1.5 block text-[13px] leading-[18px] font-medium text-[#344054]"
                    >
                      Expected Payday Day of Month
                    </label>
                    <div class="relative">
                      <select
                        id="settings-payday"
                        v-model.number="expectedPayday"
                        class="h-[46px] w-full appearance-none rounded-[12px] border border-[#E4E7EC] bg-white pl-3.5 pr-10 text-[14px] text-[#101828] focus:border-[#33A7F5] focus:outline-none transition-colors cursor-pointer"
                        @change="markDirty"
                      >
                        <option v-for="day in 31" :key="day" :value="day">
                          {{ ordinal(day) }}
                        </option>
                      </select>
                      <ChevronDown
                        class="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </form>

          <!-- Notifications -->
          <section>
            <h2 class="mb-3 text-[16px] leading-[24px] font-medium text-[#101828]">
              Notifications
            </h2>

            <div class="rounded-[18px] border border-[#EBEBEB] bg-white p-5">
              <!-- Segmented Tabs -->
              <div class="mb-5 inline-flex flex-wrap rounded-[10px] bg-[#F5F6F8] p-1">
                <button
                  type="button"
                  :class="[
                    'rounded-[8px] px-3.5 py-1.5 text-[13px] leading-[18px] transition-colors cursor-pointer',
                    activeNotifTab === 'push'
                      ? 'bg-[#EBF6FF] font-medium text-[#33A7F5]'
                      : 'font-normal text-[#667085] hover:text-[#101828]',
                  ]"
                  @click="activeNotifTab = 'push'"
                >
                  Push Notifications
                </button>
                <button
                  type="button"
                  :class="[
                    'rounded-[8px] px-3.5 py-1.5 text-[13px] leading-[18px] transition-colors cursor-pointer',
                    activeNotifTab === 'sms'
                      ? 'bg-[#EBF6FF] font-medium text-[#33A7F5]'
                      : 'font-normal text-[#667085] hover:text-[#101828]',
                  ]"
                  @click="activeNotifTab = 'sms'"
                >
                  SMS Alerts
                </button>
                <button
                  type="button"
                  :class="[
                    'rounded-[8px] px-3.5 py-1.5 text-[13px] leading-[18px] transition-colors cursor-pointer',
                    activeNotifTab === 'email'
                      ? 'bg-[#EBF6FF] font-medium text-[#33A7F5]'
                      : 'font-normal text-[#667085] hover:text-[#101828]',
                  ]"
                  @click="activeNotifTab = 'email'"
                >
                  Email Notifications
                </button>
              </div>

              <!-- Toggle Rows -->
              <div class="space-y-4">
                <div
                  v-for="item in NOTIFICATION_ITEMS"
                  :key="item.key"
                  class="flex items-center justify-between gap-4"
                >
                  <span class="text-[14px] leading-[20px] text-[#101828]">
                    {{ item.label }}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    :aria-checked="channelPrefs[activeNotifTab][item.key]"
                    :aria-label="item.label"
                    :class="[
                      'relative inline-flex h-[24px] w-[42px] shrink-0 items-center rounded-full transition-colors cursor-pointer',
                      channelPrefs[activeNotifTab][item.key] ? 'bg-[#33A7F5]' : 'bg-[#E4E7EC]',
                    ]"
                    @click="toggleNotification(item.key)"
                  >
                    <span
                      :class="[
                        'inline-block h-[20px] w-[20px] rounded-full bg-white shadow-xs transition-transform',
                        channelPrefs[activeNotifTab][item.key] ? 'translate-x-[20px]' : 'translate-x-[2px]',
                      ]"
                    />
                  </button>
                </div>
              </div>
            </div>
          </section>

          <!-- Security -->
          <section>
            <h2 class="mb-3 text-[16px] leading-[24px] font-medium text-[#101828]">
              Security
            </h2>

            <div
              class="flex flex-col justify-between gap-3 rounded-[18px] border border-[#EBEBEB] bg-white px-5 py-4 sm:flex-row sm:items-center"
            >
              <div>
                <p class="text-[15px] leading-[22px] font-medium text-[#101828]">Password</p>
                <p class="mt-0.5 text-[13px] leading-[18px] text-[#98A2B3]">
                  {{ passwordUpdatedLabel }}
                </p>
              </div>
              <button
                type="button"
                class="inline-flex h-[42px] shrink-0 items-center justify-center rounded-[12px] border border-[#33A7F5] bg-white px-5 text-[14px] font-medium text-[#33A7F5] hover:bg-[#33A7F5]/5 transition-colors cursor-pointer"
                @click="openPasswordModal"
              >
                Change password
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>

    <!-- Change Password Modal -->
    <div
      v-if="passwordModalOpen"
      class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-[6px]"
      @click.self="!savingPassword && (passwordModalOpen = false)"
    >
      <div class="flex max-h-[90dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-[24px] bg-white shadow-[0_24px_56px_rgba(16,24,40,0.18)]">
        <div class="flex shrink-0 items-center justify-between border-b border-[#EAECF0] px-6 py-4 sm:py-5">
          <h3 class="text-[18px] font-semibold text-[#101828]">Change password</h3>
          <button
            type="button"
            aria-label="Close modal"
            :disabled="savingPassword"
            class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F5F6F8] hover:text-[#101828] cursor-pointer"
            @click="passwordModalOpen = false"
          >
            <X class="h-5 w-5" />
          </button>
        </div>

        <form class="flex-1 space-y-4 overflow-y-auto px-6 py-5" @submit.prevent="handleChangePassword">
          <div
            v-if="passwordError"
            class="rounded-[12px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700"
          >
            {{ passwordError }}
          </div>
          <div
            v-if="passwordSuccess"
            class="rounded-[12px] border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[13px] text-emerald-700"
          >
            {{ passwordSuccess }}
          </div>

          <div>
            <label for="pw-current" class="mb-1.5 block text-[13px] font-medium text-[#344054]">
              Current password
            </label>
            <div class="relative">
              <input
                id="pw-current"
                v-model="currentPassword"
                :type="showCurrentPw ? 'text' : 'password'"
                required
                class="h-[46px] w-full rounded-[12px] border border-[#E4E7EC] pl-3.5 pr-10 text-[14px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
              />
              <button
                type="button"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-[#667085] hover:text-[#101828] cursor-pointer"
                @click="showCurrentPw = !showCurrentPw"
              >
                <EyeOff v-if="showCurrentPw" class="h-4 w-4" />
                <Eye v-else class="h-4 w-4" />
              </button>
            </div>
          </div>

          <div>
            <label for="pw-new" class="mb-1.5 block text-[13px] font-medium text-[#344054]">
              New password
            </label>
            <div class="relative">
              <input
                id="pw-new"
                v-model="newPassword"
                :type="showNewPw ? 'text' : 'password'"
                required
                minlength="8"
                class="h-[46px] w-full rounded-[12px] border border-[#E4E7EC] pl-3.5 pr-10 text-[14px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
              />
              <button
                type="button"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-[#667085] hover:text-[#101828] cursor-pointer"
                @click="showNewPw = !showNewPw"
              >
                <EyeOff v-if="showNewPw" class="h-4 w-4" />
                <Eye v-else class="h-4 w-4" />
              </button>
            </div>
            <p class="mt-1 text-[12px] text-[#667085]">
              At least 8 characters with uppercase, lowercase, and a number.
            </p>
          </div>

          <div>
            <label for="pw-confirm" class="mb-1.5 block text-[13px] font-medium text-[#344054]">
              Confirm new password
            </label>
            <input
              id="pw-confirm"
              v-model="confirmNewPassword"
              type="password"
              required
              minlength="8"
              class="h-[46px] w-full rounded-[12px] border border-[#E4E7EC] px-3.5 text-[14px] text-[#101828] focus:border-[#33A7F5] focus:outline-none"
            />
          </div>

          <div class="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              :disabled="savingPassword"
              class="inline-flex h-[48px] items-center justify-center rounded-[12px] border border-[#D0D5DD] bg-white text-[14px] font-medium text-[#344054] hover:bg-[#F9FAFB] disabled:opacity-50 cursor-pointer"
              @click="passwordModalOpen = false"
            >
              Cancel
            </button>
            <button
              type="submit"
              :disabled="savingPassword"
              class="inline-flex h-[48px] items-center justify-center gap-2 rounded-[12px] bg-[#33A7F5] text-[14px] font-medium text-white hover:bg-[#2986C4] disabled:opacity-60 cursor-pointer"
            >
              <Loader2 v-if="savingPassword" class="h-4 w-4 animate-spin" />
              <span>{{ savingPassword ? "Updating..." : "Update password" }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Support Modal -->
    <div
      v-if="supportModalOpen"
      class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-[6px]"
      @click.self="supportModalOpen = false"
    >
      <div class="max-h-[90dvh] w-full max-w-[400px] overflow-y-auto rounded-[24px] bg-white shadow-[0_24px_56px_rgba(16,24,40,0.18)]">
        <div class="flex items-center justify-between border-b border-[#EAECF0] px-6 py-5">
          <h3 class="text-[18px] font-semibold text-[#101828]">PaySplit Support</h3>
          <button
            type="button"
            aria-label="Close support dialog"
            class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F5F6F8] cursor-pointer"
            @click="supportModalOpen = false"
          >
            <X class="h-5 w-5" />
          </button>
        </div>
        <div class="space-y-3 px-6 py-5 text-[14px] leading-[21px] text-[#475467]">
          <p>
            Need help with your salary account, KYC verification, or split rules? Reach our 24/7
            support desk directly:
          </p>
          <a
            href="mailto:support@paysplit.app?subject=PaySplit%20Account%20Support"
            class="inline-flex h-[46px] w-full items-center justify-center rounded-[12px] bg-[#33A7F5] text-[14px] font-medium text-white hover:bg-[#2986C4] transition-colors"
          >
            Email support@paysplit.app
          </a>
        </div>
      </div>
    </div>
  </AppShell>
</template>
