<script setup lang="ts">
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import {
  AlertTriangle,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  RefreshCw,
  UploadCloud,
} from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { RouterLink, useRouter } from "vue-router";
import AppShell from "@/components/AppShell.vue";
import SuccessCheckBadge from "@/components/SuccessCheckBadge.vue";
import { ApiError } from "@/lib/api";
import { authApi } from "@/lib/auth.api";
import { kycApi } from "@/lib/kyc.api";
import { useAuthStore } from "@/stores/auth.store";

const props = withDefaults(
  defineProps<{
    initialStep?: 1 | 2 | 3;
  }>(),
  {
    initialStep: undefined,
  }
);

const router = useRouter();
const auth = useAuthStore();
const queryClient = useQueryClient();

interface CountryOption {
  code: string;
  name: string;
  dialCode: string;
  placeholder: string;
}

const countries: CountryOption[] = [
  { code: "NG", name: "Nigeria", dialCode: "+234", placeholder: "803 456 7890" },
  { code: "US", name: "United States", dialCode: "+1", placeholder: "415 555 0199" },
  { code: "GB", name: "United Kingdom", dialCode: "+44", placeholder: "7700 900077" },
  { code: "CA", name: "Canada", dialCode: "+1", placeholder: "416 555 0144" },
  { code: "GH", name: "Ghana", dialCode: "+233", placeholder: "24 123 4567" },
  { code: "KE", name: "Kenya", dialCode: "+254", placeholder: "712 345 678" },
  { code: "ZA", name: "South Africa", dialCode: "+27", placeholder: "82 123 4567" },
];

const steps = [
  { id: 1 as const, label: "Profile Basics" },
  { id: 2 as const, label: "Identity Verification" },
  { id: 3 as const, label: "Biometrics Liveness" },
];

const {
  data: kycStatus,
  isLoading,
  refetch,
} = useQuery({
  queryKey: ["kyc-status"],
  queryFn: () => kycApi.getStatus(),
});

// Determine initial step cleanly from props or existing user/KYC state
const activeStep = ref<1 | 2 | 3>(props.initialStep ?? 1);
const stepInitialized = ref(false);

// Step 1: Profile Basics state
function parseInitialPhone(fullPhone: string | null | undefined, code: string) {
  const country = countries.find((c) => c.code === code) ?? countries[0]!;
  if (!fullPhone) return { dialCode: country.dialCode, localNumber: "" };
  const cleaned = fullPhone.trim();
  const matched = countries.find((c) => cleaned.startsWith(c.dialCode));
  if (matched) {
    return {
      dialCode: matched.dialCode,
      localNumber: cleaned.slice(matched.dialCode.length).trim(),
    };
  }
  return { dialCode: country.dialCode, localNumber: cleaned.replace(/^\+/, "") };
}

const countryCode = ref(auth.user?.countryCode ?? "NG");
const parsedPhone = parseInitialPhone(auth.user?.phoneNumber, countryCode.value);
const dialCode = ref(parsedPhone.dialCode);
const localPhone = ref(parsedPhone.localNumber);
const savingProfile = ref(false);

const selectedCountryOption = computed(
  () => countries.find((c) => c.code === countryCode.value) ?? countries[0]!
);

watch(countryCode, (nextCode) => {
  const match = countries.find((c) => c.code === nextCode);
  if (match) {
    dialCode.value = match.dialCode;
  }
  verificationRegion.value = nextCode === "NG" ? "NG" : "INTL";
  if (nextCode === "NG") {
    idType.value = "BVN";
  } else {
    idType.value = "PASSPORT";
  }
});

// Step 2: Identity Verification state
const verificationRegion = ref<"NG" | "INTL">(countryCode.value === "NG" ? "NG" : "INTL");
const idType = ref<"BVN" | "NIN" | "PASSPORT" | "NATIONAL_ID">(
  countryCode.value === "NG" ? "BVN" : "PASSPORT"
);
const idNumber = ref("");
const internationalDocFileName = ref<string | null>(null);
const submittingIdentity = ref(false);

function selectRegion(region: "NG" | "INTL") {
  verificationRegion.value = region;
  idNumber.value = "";
  errorMessage.value = null;
  if (region === "NG") {
    idType.value = "BVN";
  } else {
    idType.value = "PASSPORT";
  }
}

function handleInternationalDocChange(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) {
    errorMessage.value = "Document file must be 2MB or smaller (PNG, JPG).";
    return;
  }
  errorMessage.value = null;
  internationalDocFileName.value = file.name;
}

// Step 3: Biometric Liveness state
const videoEl = ref<HTMLVideoElement | null>(null);
const bgVideoEl = ref<HTMLVideoElement | null>(null);
const canvasEl = ref<HTMLCanvasElement | null>(null);
const cameraStream = ref<MediaStream | null>(null);
const cameraActive = ref(false);
const capturedImage = ref<string | null>(null);
const submittingLiveness = ref(false);
const showApprovedModal = ref(false);

// Shared feedback state
const errorMessage = ref<string | null>(null);

const needsLiveness = computed(() => {
  const rec = kycStatus.value?.latestRecord;
  if (!rec) return false;
  return (
    (rec.status === "IN_PROGRESS" ||
      rec.status === "PENDING_REVIEW" ||
      rec.status === "ACTION_REQUIRED") &&
    (rec.livenessStatus === "NOT_STARTED" || rec.livenessStatus === "FAILED")
  );
});

const isPendingReview = computed(
  () => kycStatus.value?.kycStatus === "PENDING_REVIEW" && !needsLiveness.value
);

const isApproved = computed(() => kycStatus.value?.kycStatus === "APPROVED");

const approvedDocLabel = computed(() => {
  const t = kycStatus.value?.latestRecord?.idType ?? idType.value;
  if (t === "NIN") return "NIN";
  if (t === "PASSPORT") return "Passport";
  if (t === "NATIONAL_ID") return "Driver's License";
  return "BVN";
});

watch(
  [kycStatus, () => auth.user],
  ([status, user]) => {
    if (status?.kycStatus === "APPROVED") {
      showApprovedModal.value = true;
      activeStep.value = 3;
      stepInitialized.value = true;
      return;
    }

    if (stepInitialized.value) return;

    if (props.initialStep) {
      activeStep.value = props.initialStep;
      stepInitialized.value = true;
      return;
    }

    if (needsLiveness.value) {
      activeStep.value = 3;
    } else if (user?.countryCode && user?.phoneNumber) {
      activeStep.value = 2;
    } else {
      activeStep.value = 1;
    }
    stepInitialized.value = true;
  },
  { immediate: true }
);

function stopCamera() {
  if (cameraStream.value) {
    for (const track of cameraStream.value.getTracks()) {
      track.stop();
    }
    cameraStream.value = null;
  }
  cameraActive.value = false;
}

onBeforeUnmount(stopCamera);

async function handleSaveProfileBasics() {
  errorMessage.value = null;
  const trimmedPhone = localPhone.value.replace(/\s+/g, "").trim();
  if (!trimmedPhone) {
    errorMessage.value = "Please enter your mobile phone number.";
    return;
  }
  savingProfile.value = true;
  try {
    const fullPhone = trimmedPhone.startsWith("+")
      ? trimmedPhone
      : `${dialCode.value}${trimmedPhone.replace(/^0+/, "")}`;
    const res = await authApi.updateProfile({
      countryCode: countryCode.value,
      phoneNumber: fullPhone,
    });
    auth.setUser(res.user);
    activeStep.value = 2;
  } catch (err) {
    errorMessage.value =
      err instanceof ApiError ? err.message : "Could not save profile basics. Please try again.";
  } finally {
    savingProfile.value = false;
  }
}

async function handleIdentitySubmit() {
  errorMessage.value = null;
  const trimmedId = idNumber.value.trim();

  if (verificationRegion.value === "NG") {
    if (!/^\d{11}$/.test(trimmedId)) {
      errorMessage.value = `${idType.value} must be exactly 11 digits.`;
      return;
    }
  } else if (trimmedId.length < 5) {
    errorMessage.value = "Please enter your document number (at least 5 characters).";
    return;
  }

  submittingIdentity.value = true;
  try {
    // Ensure user's countryCode matches chosen verification region if needed
    if (verificationRegion.value === "NG" && auth.user?.countryCode !== "NG") {
      const updated = await authApi.updateProfile({ countryCode: "NG" });
      auth.setUser(updated.user);
    } else if (verificationRegion.value === "INTL" && auth.user?.countryCode === "NG") {
      const updated = await authApi.updateProfile({ countryCode: "US" });
      auth.setUser(updated.user);
    }

    const res = await kycApi.submitIdentity({
      idType: idType.value,
      idNumber: trimmedId,
    });
    await queryClient.invalidateQueries({ queryKey: ["kyc-status"] });
    const me = await authApi.me();
    auth.setUser(me.user);

    if (res.kycStatus === "APPROVED") {
      showApprovedModal.value = true;
    } else {
      activeStep.value = 3;
    }
  } catch (err) {
    errorMessage.value =
      err instanceof ApiError ? err.message : "Failed to verify identity. Please try again.";
  } finally {
    submittingIdentity.value = false;
  }
}

async function startCamera() {
  errorMessage.value = null;

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    errorMessage.value =
      "Your browser blocked camera APIs on this URL. Open PaySplit via http://localhost:5173 or HTTPS, or upload a selfie below.";
    return;
  }

  stopCamera();

  let stream: MediaStream;
  try {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false,
      });
    } catch (firstErr) {
      const name = firstErr instanceof DOMException ? firstErr.name : "";
      if (name === "OverconstrainedError" || name === "NotFoundError" || name === "TypeError") {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      } else {
        throw firstErr;
      }
    }

    cameraStream.value = stream;
    cameraActive.value = true;
    await nextTick();

    for (const el of [videoEl.value, bgVideoEl.value]) {
      if (el) {
        el.srcObject = stream;
        await el.play().catch(() => undefined);
      }
    }
  } catch (err) {
    const name = err instanceof DOMException ? err.name : "";
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      errorMessage.value =
        "Camera permission is blocked. Click the lock/camera icon in your browser address bar, allow Camera access, and click Take shot again (or upload a selfie below).";
    } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
      errorMessage.value =
        "No camera was detected on this device. Connect/enable a webcam or upload a clear selfie photo below.";
    } else if (name === "NotReadableError" || name === "TrackStartError") {
      errorMessage.value =
        "Your camera is currently in use by another app or browser tab. Close it and try again, or upload a selfie below.";
    } else {
      errorMessage.value =
        "Camera access was unavailable. You can upload a clear selfie photo below instead.";
    }
  }
}

function captureSelfie() {
  if (!videoEl.value || !canvasEl.value) return;
  const video = videoEl.value;
  const canvas = canvasEl.value;
  canvas.width = video.videoWidth || 640;
  canvas.height = video.videoHeight || 640;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  capturedImage.value = canvas.toDataURL("image/jpeg", 0.85);
  stopCamera();
}

function handleSelfieFileUpload(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  if (file.size > 3_500_000) {
    errorMessage.value = "Selfie image must be under 3.5MB.";
    return;
  }
  errorMessage.value = null;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === "string") {
      capturedImage.value = reader.result;
      stopCamera();
    }
  };
  reader.readAsDataURL(file);
}

async function handlePrimaryLivenessAction() {
  if (capturedImage.value) {
    await handleLivenessSubmit();
    return;
  }
  if (cameraActive.value) {
    captureSelfie();
    return;
  }
  await startCamera();
}

async function handleLivenessSubmit() {
  if (!capturedImage.value) return;
  const recordId = kycStatus.value?.latestRecord?.id;
  if (!recordId) {
    errorMessage.value = "Please complete Step 2 (Identity Verification) first.";
    activeStep.value = 2;
    return;
  }
  errorMessage.value = null;
  submittingLiveness.value = true;
  try {
    const res = await kycApi.submitLiveness({
      kycRecordId: recordId,
      selfieBase64: capturedImage.value,
    });
    await queryClient.invalidateQueries({ queryKey: ["kyc-status"] });
    const me = await authApi.me();
    auth.setUser(me.user);
    if (res.kycStatus === "APPROVED") {
      showApprovedModal.value = true;
    }
  } catch (err) {
    errorMessage.value =
      err instanceof ApiError ? err.message : "Liveness check failed. Please retake your photo.";
  } finally {
    submittingLiveness.value = false;
  }
}

function handlePrevious() {
  errorMessage.value = null;
  stopCamera();
  if (activeStep.value === 3) {
    activeStep.value = 2;
  } else if (activeStep.value === 2) {
    activeStep.value = 1;
  }
}

function handleSkipStep() {
  errorMessage.value = null;
  stopCamera();
  if (activeStep.value === 1) {
    activeStep.value = 2;
  } else if (activeStep.value === 2) {
    activeStep.value = 3;
  } else {
    void router.push("/dashboard");
  }
}

function goToStep(stepId: 1 | 2 | 3) {
  if (stepId === activeStep.value) return;
  errorMessage.value = null;
  stopCamera();
  activeStep.value = stepId;
}

onMounted(() => {
  if (auth.user?.countryCode) {
    countryCode.value = auth.user.countryCode;
  }
});
</script>

<template>
  <AppShell>
    <div class="mx-auto max-w-[1200px] py-2">
      <!-- Page Header + Breadcrumb matching Figma -->
      <div class="mb-6">
        <h1 class="text-[24px] leading-[32px] font-semibold tracking-[-0.015em] text-[#111827]">
          Complete KYC
        </h1>
        <nav aria-label="Breadcrumb" class="mt-1 flex items-center gap-1.5 text-[13px]">
          <RouterLink to="/dashboard" class="font-medium text-[#33A7F5] hover:underline">
            Dashboard
          </RouterLink>
          <span class="text-[#9A9A9A]">/</span>
          <span class="text-[#7C7C7C]">Onboarding</span>
        </nav>
      </div>

      <!-- Loading state -->
      <div
        v-if="isLoading"
        class="flex min-h-[540px] items-center justify-center rounded-[20px] border border-[#EBEBEB] bg-white"
      >
        <div class="flex items-center gap-2.5 text-[14px] text-[#7C7C7C]">
          <Loader2 class="h-5 w-5 animate-spin text-[#33A7F5]" />
          <span>Loading verification status...</span>
        </div>
      </div>

      <!-- Main 2-Column KYC Wizard Container matching Figma 1440x951 -->
      <div
        v-else
        class="grid grid-cols-1 gap-5 rounded-[20px] border border-[#EBEBEB] bg-white p-4 sm:p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] lg:grid-cols-[310px_1fr] lg:min-h-[600px]"
      >
        <!-- Left Soft-Blue Stepper Sidebar -->
        <aside
          class="flex flex-col items-center justify-between rounded-[16px] border border-[#E2F0FB] px-6 py-10 text-center"
          style="background: linear-gradient(180deg, #E8F4FD 0%, #F2F8FD 48%, #F9FCFF 100%)"
        >
          <!-- Top 3D Stacked ID Card Icon matching Figma -->
          <div class="mt-2">
            <img
              src="/kyc-icon.png"
              alt=""
              aria-hidden="true"
              class="h-[88px] w-[88px] object-contain select-none"
            />
          </div>

          <!-- Vertical 3-Step Indicator -->
          <ol class="my-8 flex flex-col items-center gap-6">
            <li v-for="step in steps" :key="step.id" class="flex flex-col items-center">
              <button
                type="button"
                class="group flex flex-col items-center gap-2 focus:outline-none cursor-pointer"
                @click="goToStep(step.id)"
              >
                <!-- Completed step: solid black circle with white check -->
                <span
                  v-if="step.id < activeStep || isApproved"
                  class="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-[#111827] text-white transition-transform group-hover:scale-105"
                >
                  <Check class="h-3 w-3" :stroke-width="3" />
                </span>

                <!-- Active step: solid PaySplit blue circle with white check -->
                <span
                  v-else-if="step.id === activeStep"
                  class="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-[#33A7F5] text-white shadow-[0_2px_8px_rgba(51,167,245,0.35)]"
                >
                  <Check class="h-3 w-3" :stroke-width="3" />
                </span>

                <!-- Upcoming step: outline gray circle with faint check -->
                <span
                  v-else
                  class="flex h-[22px] w-[22px] items-center justify-center rounded-full border border-[#C7CDD4] bg-transparent text-[#C7CDD4] transition-colors group-hover:border-[#9A9A9A]"
                >
                  <Check class="h-3 w-3" :stroke-width="2.5" />
                </span>

                <span
                  class="text-[13px] transition-colors"
                  :class="
                    step.id === activeStep && !isApproved
                      ? 'font-medium text-[#33A7F5]'
                      : step.id < activeStep || isApproved
                        ? 'font-medium text-[#5F5F5F]'
                        : 'font-normal text-[#8E959E]'
                  "
                >
                  {{ step.label }}
                </span>
              </button>
            </li>
          </ol>

          <!-- Bottom Sidebar Helper Copy -->
          <p class="max-w-[230px] text-[12px] leading-[18px] text-[#414141]">
            We'll use this number for verification and important messages about your account.
          </p>
        </aside>

        <!-- Right Main Form Card -->
        <section class="flex flex-col overflow-hidden rounded-[16px] border border-[#EBEBEB] bg-white">
          <!-- Top Card Navigation Bar (< Previous | Skip step >) -->
          <div class="flex items-center justify-between border-b border-[#F2F2F2] bg-[#FAFAFA] px-6 py-3.5 sm:px-7">
            <button
              type="button"
              :disabled="activeStep === 1"
              class="inline-flex items-center gap-1 text-[13px] font-medium transition-colors"
              :class="
                activeStep === 1
                  ? 'text-[#B5B5B5] cursor-not-allowed'
                  : 'text-[#5F5F5F] hover:text-[#111827] cursor-pointer'
              "
              @click="handlePrevious"
            >
              <ChevronLeft class="h-3.5 w-3.5" />
              <span>Previous</span>
            </button>

            <button
              type="button"
              class="inline-flex items-center gap-1 text-[13px] font-medium text-[#33A7F5] hover:text-[#2986C4] cursor-pointer transition-colors"
              @click="handleSkipStep"
            >
              <span>Skip step</span>
              <ChevronRight class="h-3.5 w-3.5" />
            </button>
          </div>

          <!-- Inner Centered Step Content -->
          <div class="flex flex-1 flex-col justify-between px-6 py-8 sm:px-12 sm:py-10">
            <div class="mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-between">
              <!-- Rejection / Error / Review Banners -->
              <div class="space-y-3 mb-5 empty:mb-0">
                <div
                  v-if="errorMessage"
                  role="alert"
                  class="rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700"
                >
                  {{ errorMessage }}
                </div>

                <div
                  v-if="
                    kycStatus?.kycStatus === 'REJECTED' ||
                    kycStatus?.kycStatus === 'ACTION_REQUIRED'
                  "
                  class="flex items-start gap-2.5 rounded-[10px] border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-800"
                >
                  <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <p class="font-medium">
                      {{
                        kycStatus.kycStatus === "REJECTED"
                          ? "Previous verification attempt was rejected"
                          : "Additional verification required"
                      }}
                    </p>
                    <p v-if="kycStatus.latestRecord?.rejectionReason" class="mt-0.5 text-[12px]">
                      {{ kycStatus.latestRecord.rejectionReason }}
                    </p>
                  </div>
                </div>

                <div
                  v-if="isPendingReview"
                  class="flex items-center justify-between gap-3 rounded-[10px] border border-[#CBE7FC] bg-[#F2F9FE] px-4 py-3 text-[13px] text-[#144362]"
                >
                  <div class="flex items-center gap-2.5">
                    <Clock class="h-4 w-4 shrink-0 text-[#33A7F5]" />
                    <span>Your verification is currently under review.</span>
                  </div>
                  <button
                    type="button"
                    class="inline-flex items-center gap-1 rounded-[8px] border border-[#CBE7FC] bg-white px-2.5 py-1 text-[12px] font-medium text-[#144362] hover:bg-[#EAF5FE] cursor-pointer"
                    @click="refetch()"
                  >
                    <RefreshCw class="h-3.5 w-3.5" />
                    Refresh
                  </button>
                </div>
              </div>

              <!-- ================= STEP 1: PROFILE BASICS ================= -->
              <form
                v-if="activeStep === 1"
                novalidate
                class="flex flex-1 flex-col justify-between"
                @submit.prevent="handleSaveProfileBasics"
              >
                <div>
                  <h2 class="text-[22px] leading-[28px] font-semibold tracking-[-0.015em] text-[#111827]">
                    Profile Basics
                  </h2>
                  <p class="mt-1.5 text-[13.5px] leading-[20px] text-[#7C7C7C]">
                    Select your operating region and default currency for salary processing.
                  </p>

                  <div class="mt-6 space-y-5">
                    <!-- Country Select -->
                    <div>
                      <label for="kyc-country" class="block text-[12.5px] font-medium text-[#414141]">
                        Country
                      </label>
                      <div class="relative mt-1.5">
                        <select
                          id="kyc-country"
                          v-model="countryCode"
                          class="block h-[46px] w-full appearance-none rounded-[10px] border border-[#E2E5E9] bg-white px-3.5 pr-10 text-[14px] text-[#111827] focus:border-[#33A7F5] focus:outline-none focus:ring-2 focus:ring-[#33A7F5]/20 transition-colors"
                        >
                          <option v-for="c in countries" :key="c.code" :value="c.code">
                            {{ c.name }}
                          </option>
                        </select>
                        <ChevronDown
                          class="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F5F5F]"
                        />
                      </div>
                    </div>

                    <!-- Split Mobile Phone Number Input (+234 v | 803 456 7890) -->
                    <div>
                      <label for="kyc-phone" class="block text-[12.5px] font-medium text-[#414141]">
                        Mobile Phone Number
                      </label>
                      <div
                        class="mt-1.5 flex h-[46px] w-full items-center overflow-hidden rounded-[10px] border border-[#E2E5E9] bg-white focus-within:border-[#33A7F5] focus-within:ring-2 focus-within:ring-[#33A7F5]/20 transition-colors"
                      >
                        <div class="relative flex h-full items-center border-r border-[#E2E5E9] bg-white">
                          <select
                            v-model="dialCode"
                            aria-label="Country dial code"
                            class="h-full appearance-none bg-transparent pl-3.5 pr-7 text-[13.5px] text-[#414141] focus:outline-none cursor-pointer"
                          >
                            <option value="+234">+234</option>
                            <option value="+1">+1</option>
                            <option value="+44">+44</option>
                            <option value="+233">+233</option>
                            <option value="+254">+254</option>
                            <option value="+27">+27</option>
                          </select>
                          <ChevronDown
                            class="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7C7C7C]"
                          />
                        </div>
                        <input
                          id="kyc-phone"
                          v-model="localPhone"
                          type="tel"
                          autocomplete="tel-national"
                          :placeholder="selectedCountryOption.placeholder"
                          class="h-full flex-1 bg-transparent px-3.5 text-[14px] text-[#111827] placeholder:text-[#9A9A9A] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div class="mt-10 pt-4">
                  <button
                    type="submit"
                    :disabled="savingProfile"
                    class="inline-flex h-[46px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#33A7F5] px-4 text-[14px] font-medium text-white hover:bg-[#2596E3] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5] disabled:opacity-60 cursor-pointer transition-colors"
                  >
                    <Loader2 v-if="savingProfile" class="h-4 w-4 animate-spin" />
                    <span>{{ savingProfile ? "Saving..." : "Continue" }}</span>
                  </button>
                </div>
              </form>

              <!-- ================= STEP 2: IDENTITY VERIFICATION ================= -->
              <form
                v-else-if="activeStep === 2"
                novalidate
                class="flex flex-1 flex-col justify-between"
                @submit.prevent="handleIdentitySubmit"
              >
                <div>
                  <h2 class="text-[22px] leading-[28px] font-semibold tracking-[-0.015em] text-[#111827]">
                    Select Verification Region
                  </h2>
                  <p class="mt-1.5 text-[13.5px] leading-[20px] text-[#7C7C7C]">
                    Provide government identification credentials corresponding to your country.
                  </p>

                  <!-- Two Region Radio Cards -->
                  <div class="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <button
                      type="button"
                      class="flex items-center justify-between rounded-[12px] border px-4 py-3.5 text-left transition-all cursor-pointer"
                      :class="
                        verificationRegion === 'NG'
                          ? 'border-[#1A1A1A] bg-white shadow-[0_1px_4px_rgba(15,23,42,0.06)]'
                          : 'border-[#EBEBEB] bg-white hover:border-[#D0D5DD]'
                      "
                      @click="selectRegion('NG')"
                    >
                      <div>
                        <p class="text-[13.5px] font-semibold text-[#111827]">Nigeria Identity</p>
                        <p class="mt-0.5 text-[12px] text-[#7C7C7C]">BVN + NIN</p>
                      </div>
                      <span
                        class="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition-colors"
                        :class="
                          verificationRegion === 'NG'
                            ? 'border-[#1A1A1A]'
                            : 'border-[#D7D7D7]'
                        "
                      >
                        <span
                          v-if="verificationRegion === 'NG'"
                          class="h-[9px] w-[9px] rounded-full bg-[#1A1A1A]"
                        />
                      </span>
                    </button>

                    <button
                      type="button"
                      class="flex items-center justify-between rounded-[12px] border px-4 py-3.5 text-left transition-all cursor-pointer"
                      :class="
                        verificationRegion === 'INTL'
                          ? 'border-[#1A1A1A] bg-white shadow-[0_1px_4px_rgba(15,23,42,0.06)]'
                          : 'border-[#EBEBEB] bg-white hover:border-[#D0D5DD]'
                      "
                      @click="selectRegion('INTL')"
                    >
                      <div>
                        <p class="text-[13.5px] font-semibold text-[#111827]">International ID</p>
                        <p class="mt-0.5 text-[12px] text-[#7C7C7C]">Passport / Driver's License</p>
                      </div>
                      <span
                        class="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition-colors"
                        :class="
                          verificationRegion === 'INTL'
                            ? 'border-[#1A1A1A]'
                            : 'border-[#D7D7D7]'
                        "
                      >
                        <span
                          v-if="verificationRegion === 'INTL'"
                          class="h-[9px] w-[9px] rounded-full bg-[#1A1A1A]"
                        />
                      </span>
                    </button>
                  </div>

                  <!-- Verification Method Segmented Control -->
                  <div class="mt-5">
                    <label class="block text-[12.5px] font-medium text-[#414141]">
                      Select Identity Verification Method <span class="text-[#111827]">*</span>
                    </label>

                    <!-- Nigeria Methods -->
                    <template v-if="verificationRegion === 'NG'">
                      <div class="mt-2 inline-flex flex-wrap items-center gap-1 rounded-[8px] bg-[#F5F6F8] p-1">
                        <button
                          type="button"
                          class="rounded-[6px] px-3 py-1.5 text-[12.5px] transition-colors cursor-pointer"
                          :class="
                            idType === 'BVN'
                              ? 'bg-[#E5E7EB] font-medium text-[#111827]'
                              : 'text-[#7C7C7C] hover:text-[#414141]'
                          "
                          @click="idType = 'BVN'"
                        >
                          Bank Verification Number (BVN)
                        </button>
                        <button
                          type="button"
                          class="rounded-[6px] px-3 py-1.5 text-[12.5px] transition-colors cursor-pointer"
                          :class="
                            idType === 'NIN'
                              ? 'bg-[#E5E7EB] font-medium text-[#111827]'
                              : 'text-[#7C7C7C] hover:text-[#414141]'
                          "
                          @click="idType = 'NIN'"
                        >
                          National ID (NIN)
                        </button>
                      </div>

                      <input
                        id="kyc-ng-id"
                        v-model="idNumber"
                        type="text"
                        inputmode="numeric"
                        maxlength="11"
                        :placeholder="idType === 'BVN' ? 'e.g., 22234918239' : 'e.g., 12345678901'"
                        class="mt-3 block h-[46px] w-full rounded-[10px] border border-[#E2E5E9] bg-white px-3.5 text-[14px] text-[#111827] placeholder:text-[#9A9A9A] focus:border-[#33A7F5] focus:outline-none focus:ring-2 focus:ring-[#33A7F5]/20 transition-colors"
                      />

                      <p class="mt-2.5 text-[11.5px] leading-[17px] text-[#6B7280]">
                        {{
                          idType === "BVN"
                            ? "Dial *565*0# on your registered mobile number to check BVN. Your identifier is strictly encrypted and transmitted via secure TLS to the approved verification provider. It is never logged in plaintext."
                            : "Dial *346# on your registered mobile number to check NIN. Your identifier is strictly encrypted and transmitted via secure TLS to the approved verification provider. It is never logged in plaintext."
                        }}
                      </p>
                    </template>

                    <!-- International Methods -->
                    <template v-else>
                      <div class="mt-2 inline-flex flex-wrap items-center gap-1 rounded-[8px] bg-[#F5F6F8] p-1">
                        <button
                          type="button"
                          class="rounded-[6px] px-3 py-1.5 text-[12.5px] transition-colors cursor-pointer"
                          :class="
                            idType === 'PASSPORT'
                              ? 'bg-[#E5E7EB] font-medium text-[#111827]'
                              : 'text-[#7C7C7C] hover:text-[#414141]'
                          "
                          @click="idType = 'PASSPORT'"
                        >
                          Passport
                        </button>
                        <button
                          type="button"
                          class="rounded-[6px] px-3 py-1.5 text-[12.5px] transition-colors cursor-pointer"
                          :class="
                            idType === 'NATIONAL_ID'
                              ? 'bg-[#E5E7EB] font-medium text-[#111827]'
                              : 'text-[#7C7C7C] hover:text-[#414141]'
                          "
                          @click="idType = 'NATIONAL_ID'"
                        >
                          Driver's License
                        </button>
                      </div>

                      <!-- Upload Dropzone matching Figma -->
                      <label
                        class="mt-3 flex min-h-[112px] w-full flex-col items-center justify-center rounded-[12px] border border-[#E5E7EB] bg-white px-4 py-5 text-center hover:border-[#33A7F5]/60 hover:bg-[#F9FCFF] cursor-pointer transition-colors"
                      >
                        <span
                          class="flex h-9 w-9 items-center justify-center rounded-full bg-[#F3F4F6] text-[#5F5F5F]"
                        >
                          <UploadCloud class="h-4 w-4" />
                        </span>
                        <p class="mt-2.5 text-[13px] text-[#5F5F5F]">
                          <span class="font-semibold text-[#111827]">Click to upload</span>
                          or drag and drop
                        </p>
                        <p class="mt-0.5 text-[11.5px] text-[#8E959E]">
                          {{
                            internationalDocFileName
                              ? `Selected: ${internationalDocFileName}`
                              : "PNG, JPG (up to 2MB)"
                          }}
                        </p>
                        <input
                          type="file"
                          accept="image/png,image/jpeg"
                          class="hidden"
                          @change="handleInternationalDocChange"
                        />
                      </label>

                      <!-- Document Number Input for backend API validation -->
                      <input
                        id="kyc-intl-id"
                        v-model="idNumber"
                        type="text"
                        :placeholder="
                          idType === 'PASSPORT'
                            ? 'Enter passport number (e.g., A12345678)'
                            : 'Enter driver\'s license number'
                        "
                        class="mt-3 block h-[44px] w-full rounded-[10px] border border-[#E2E5E9] bg-white px-3.5 text-[13.5px] text-[#111827] placeholder:text-[#9A9A9A] focus:border-[#33A7F5] focus:outline-none focus:ring-2 focus:ring-[#33A7F5]/20 transition-colors"
                      />
                    </template>
                  </div>
                </div>

                <div class="mt-8 pt-4">
                  <button
                    type="submit"
                    :disabled="submittingIdentity"
                    class="inline-flex h-[46px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#33A7F5] px-4 text-[14px] font-medium text-white hover:bg-[#2596E3] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5] disabled:opacity-60 cursor-pointer transition-colors"
                  >
                    <Loader2 v-if="submittingIdentity" class="h-4 w-4 animate-spin" />
                    <span>
                      {{
                        submittingIdentity
                          ? "Verifying..."
                          : verificationRegion === "NG"
                            ? `Verify ${idType}`
                            : "Submit for verification"
                      }}
                    </span>
                  </button>
                </div>
              </form>

              <!-- ================= STEP 3: BIOMETRIC LIVENESS ================= -->
              <div v-else class="flex flex-1 flex-col justify-between">
                <div>
                  <h2 class="text-[22px] leading-[28px] font-semibold tracking-[-0.015em] text-[#111827]">
                    Biometric Liveness Verification
                  </h2>
                  <p class="mt-1.5 text-[13.5px] leading-[20px] text-[#7C7C7C]">
                    Ensure you are in good lighting. Look directly into the camera frame.
                  </p>

                  <!-- Gray Camera Frame with Centered Green-Bordered Oval matching Figma -->
                  <div
                    class="relative mt-6 flex h-[248px] w-full items-center justify-center overflow-hidden rounded-[14px] bg-[#F3F4F6]"
                  >
                    <!-- Soft dimmed background stream when camera is live -->
                    <video
                      v-if="cameraActive"
                      ref="bgVideoEl"
                      autoplay
                      playsinline
                      muted
                      class="pointer-events-none absolute inset-0 h-full w-full scale-x-[-1] object-cover opacity-20 blur-[1px]"
                    />
                    <img
                      v-else-if="capturedImage"
                      :src="capturedImage"
                      alt=""
                      aria-hidden="true"
                      class="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-15 blur-[2px]"
                    />

                    <!-- Centered Green-Ringed Face Oval -->
                    <div
                      class="relative z-10 flex h-[200px] w-[196px] items-center justify-center overflow-hidden rounded-full border-[2.5px] border-[#34C759] bg-[#E8ECEF] shadow-sm"
                    >
                      <video
                        v-if="cameraActive"
                        ref="videoEl"
                        autoplay
                        playsinline
                        muted
                        class="h-full w-full scale-x-[-1] object-cover"
                      />
                      <img
                        v-else-if="capturedImage"
                        :src="capturedImage"
                        alt="Captured liveness selfie"
                        class="h-full w-full object-cover"
                      />
                      <div v-else class="flex flex-col items-center justify-center text-[#7C7C7C]">
                        <Camera class="h-9 w-9 text-[#9A9A9A]" :stroke-width="1.6" />
                        <span class="mt-2 text-[11.5px] font-medium text-[#7C7C7C]">
                          Camera ready
                        </span>
                      </div>
                    </div>

                    <canvas ref="canvasEl" class="hidden" />
                  </div>

                  <p class="mt-3 text-center text-[12px] font-medium text-[#414141]">
                    Position your face inside the oval
                  </p>

                  <!-- Discreet fallback & retake controls -->
                  <div class="mt-2 flex items-center justify-center gap-4 text-[12px]">
                    <button
                      v-if="capturedImage"
                      type="button"
                      class="font-medium text-[#7C7C7C] underline underline-offset-2 hover:text-[#111827] cursor-pointer"
                      @click="
                        capturedImage = null;
                        startCamera();
                      "
                    >
                      Retake photo
                    </button>
                    <label
                      class="font-medium text-[#33A7F5] hover:underline cursor-pointer"
                    >
                      Upload selfie instead
                      <input
                        type="file"
                        accept="image/*"
                        class="hidden"
                        @change="handleSelfieFileUpload"
                      />
                    </label>
                  </div>
                </div>

                <div class="mt-6 pt-3">
                  <button
                    type="button"
                    :disabled="submittingLiveness"
                    class="inline-flex h-[46px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#33A7F5] px-4 text-[14px] font-medium text-white hover:bg-[#2596E3] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5] disabled:opacity-60 cursor-pointer transition-colors"
                    @click="handlePrimaryLivenessAction"
                  >
                    <Loader2 v-if="submittingLiveness" class="h-4 w-4 animate-spin" />
                    <span>
                      {{
                        submittingLiveness
                          ? "Authenticating..."
                          : capturedImage
                            ? "Submit Liveness"
                            : "Take shot"
                      }}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>

    <!-- ================= IDENTITY APPROVED MODAL OVERLAY (Figma 415x485) ================= -->
    <Teleport to="body">
      <div
        v-if="showApprovedModal"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="kyc-approved-title"
      >
        <div
          class="relative w-full max-w-[415px] overflow-hidden rounded-[20px] bg-white text-center shadow-[0_24px_64px_rgba(0,0,0,0.28)]"
        >
          <div class="px-8 pt-6 pb-7">
            <div class="-mx-8 -mt-6">
              <SuccessCheckBadge :size="112" container-height="190px" />
            </div>

            <h2
              id="kyc-approved-title"
              class="relative z-10 mt-2 text-[22px] leading-[28px] font-semibold tracking-[-0.015em] text-[#111827]"
            >
              Identity Approved
            </h2>
            <p class="relative z-10 mx-auto mt-2 max-w-[300px] text-[13.5px] leading-[20px] text-[#7C7C7C]">
              Your {{ approvedDocLabel }} and liveness check have been authenticated by the
              provider.
            </p>
          </div>

          <div class="border-t border-[#EBEBEB] px-6 py-5">
            <button
              type="button"
              class="inline-flex h-[48px] w-full items-center justify-center rounded-[10px] bg-[#33A7F5] px-4 text-[14.5px] font-medium text-white hover:bg-[#2596E3] cursor-pointer transition-colors"
              @click="router.push('/dashboard')"
            >
              Continue to Setup Checklist
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </AppShell>
</template>
