<script setup lang="ts">
import { useQuery } from "@tanstack/vue-query";
import { Camera, CheckCircle2, Loader2, RefreshCw, ShieldCheck, Upload } from "lucide-vue-next";
import { computed, onBeforeUnmount, ref } from "vue";
import { useRouter } from "vue-router";
import AppShell from "@/components/AppShell.vue";
import { ApiError } from "@/lib/api";
import { authApi } from "@/lib/auth.api";
import { kycApi } from "@/lib/kyc.api";
import { useAuthStore } from "@/stores/auth.store";

const auth = useAuthStore();
const router = useRouter();

const { data: kycData, isLoading, refetch } = useQuery({
  queryKey: ["kyc-status"],
  queryFn: () => kycApi.getStatus(),
});

const isNigeria = computed(() => (auth.user?.countryCode ?? "NG") === "NG");

const idType = ref<"BVN" | "NIN" | "PASSPORT" | "NATIONAL_ID">(isNigeria.value ? "BVN" : "PASSPORT");
const idNumber = ref("");
const dateOfBirth = ref("");
const submittingIdentity = ref(false);
const submittingLiveness = ref(false);
const errorMessage = ref<string | null>(null);

// Camera / Liveness capture state
const videoEl = ref<HTMLVideoElement | null>(null);
const mediaStream = ref<MediaStream | null>(null);
const cameraActive = ref(false);
const capturedSelfie = ref<string | null>(null);

const needsLiveness = computed(() => {
  const rec = kycData.value?.latestRecord;
  if (!rec) return false;
  return (
    (rec.status === "IN_PROGRESS" || rec.status === "ACTION_REQUIRED") &&
    rec.livenessStatus !== "PASSED"
  );
});

const statusBadgeClass = computed(() => {
  switch (kycData.value?.kycStatus) {
    case "APPROVED":
      return "bg-emerald-50 text-emerald-700 ring-emerald-200";
    case "REJECTED":
      return "bg-red-50 text-red-700 ring-red-200";
    case "ACTION_REQUIRED":
    case "REVERIFICATION_REQUIRED":
      return "bg-amber-50 text-amber-800 ring-amber-200";
    case "PENDING_REVIEW":
    case "IN_PROGRESS":
      return "bg-sky-50 text-sky-700 ring-sky-200";
    default:
      return "bg-slate-100 text-slate-700 ring-slate-200";
  }
});

async function refreshAuthAndKyc() {
  await refetch();
  try {
    const me = await authApi.me();
    auth.setUser(me.user);
  } catch {
    // ignore
  }
}

async function onSubmitIdentity() {
  errorMessage.value = null;
  submittingIdentity.value = true;
  try {
    await kycApi.submitIdentity({
      idType: idType.value,
      idNumber: idNumber.value.trim(),
      ...(dateOfBirth.value ? { dateOfBirth: dateOfBirth.value } : {}),
    });
    idNumber.value = "";
    await refreshAuthAndKyc();
  } catch (err) {
    errorMessage.value =
      err instanceof ApiError ? err.message : "Could not submit identity details.";
  } finally {
    submittingIdentity.value = false;
  }
}

async function startCamera() {
  errorMessage.value = null;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
    mediaStream.value = stream;
    cameraActive.value = true;
    requestAnimationFrame(() => {
      if (videoEl.value) {
        videoEl.value.srcObject = stream;
      }
    });
  } catch {
    errorMessage.value =
      "Camera access was denied or unavailable. You can upload a clear selfie photo below instead.";
  }
}

function stopCamera() {
  mediaStream.value?.getTracks().forEach((t) => t.stop());
  mediaStream.value = null;
  cameraActive.value = false;
}

function captureFrame() {
  if (!videoEl.value) return;
  const canvas = document.createElement("canvas");
  canvas.width = videoEl.value.videoWidth || 640;
  canvas.height = videoEl.value.videoHeight || 480;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.drawImage(videoEl.value, 0, 0, canvas.width, canvas.height);
  capturedSelfie.value = canvas.toDataURL("image/jpeg", 0.85);
  stopCamera();
}

function onFileSelected(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === "string") {
      capturedSelfie.value = reader.result;
    }
  };
  reader.readAsDataURL(file);
}

async function onSubmitLiveness() {
  const rec = kycData.value?.latestRecord;
  if (!rec || !capturedSelfie.value) return;
  errorMessage.value = null;
  submittingLiveness.value = true;
  try {
    await kycApi.submitLiveness({
      kycRecordId: rec.id,
      selfieBase64: capturedSelfie.value,
    });
    capturedSelfie.value = null;
    await refreshAuthAndKyc();
  } catch (err) {
    errorMessage.value =
      err instanceof ApiError ? err.message : "Liveness submission failed. Please retry.";
  } finally {
    submittingLiveness.value = false;
  }
}

onBeforeUnmount(() => {
  stopCamera();
});
</script>

<template>
  <AppShell>
    <div class="mx-auto max-w-2xl space-y-6">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p class="text-xs font-semibold uppercase tracking-wide text-sky-600">
            Identity Verification (KYC)
          </p>
          <h1 class="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Verify your identity
          </h1>
          <p class="mt-1 text-sm text-slate-600">
            Complete identity and liveness verification to unlock your dedicated salary account and
            automated disbursements.
          </p>
        </div>

        <span
          v-if="kycData"
          :class="[
            'inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ring-1',
            statusBadgeClass,
          ]"
        >
          {{ kycData.kycStatus.replace(/_/g, " ") }}
        </span>
      </div>

      <div v-if="isLoading" class="rounded-2xl bg-white p-8 text-center text-sm text-slate-500 ring-1 ring-slate-200">
        <Loader2 class="mx-auto h-5 w-5 animate-spin text-sky-500" />
        <p class="mt-2">Loading verification status...</p>
      </div>

      <template v-else-if="kycData">
        <div
          v-if="!auth.hasProfileSetup"
          class="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900"
        >
          <p class="font-medium">Profile setup required first</p>
          <p class="mt-1">
            Select your country and enter your phone number so PaySplit applies the right regional
            verification flow.
          </p>
          <button
            type="button"
            class="mt-3 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
            @click="router.push('/onboarding/profile')"
          >
            Complete Profile Setup
          </button>
        </div>

        <div
          v-else-if="kycData.kycStatus === 'APPROVED'"
          class="rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200"
        >
          <CheckCircle2 class="mx-auto h-12 w-12 text-emerald-500" />
          <h2 class="mt-3 text-lg font-semibold text-slate-900">Identity verified</h2>
          <p class="mt-1 text-sm text-slate-600">{{ kycData.nextStep }}</p>
          <p v-if="kycData.latestRecord" class="mt-3 text-xs text-slate-500">
            Verified {{ kycData.latestRecord.idType }}:
            <span class="font-mono">{{ kycData.latestRecord.idNumberMasked }}</span>
          </p>
          <button
            type="button"
            class="mt-5 rounded-lg bg-sky-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-600 cursor-pointer"
            @click="router.push('/dashboard')"
          >
            Go to Dashboard
          </button>
        </div>

        <div v-else class="rounded-2xl bg-white p-6 sm:p-8 shadow-sm ring-1 ring-slate-200 space-y-5">
          <div
            v-if="errorMessage"
            role="alert"
            class="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            {{ errorMessage }}
          </div>

          <div class="rounded-xl bg-slate-50 p-4 text-sm text-slate-700">
            <p class="font-medium text-slate-900">Current guidance</p>
            <p class="mt-1">{{ kycData.nextStep }}</p>
            <p v-if="kycData.latestRecord?.rejectionReason" class="mt-1.5 text-red-700">
              Reason: {{ kycData.latestRecord.rejectionReason }}
            </p>
          </div>

          <!-- Step 2: Liveness Selfie Check -->
          <div v-if="needsLiveness" class="space-y-4">
            <div class="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ShieldCheck class="h-4 w-4 text-sky-500" />
              <span>Step 2 of 2: Liveness Selfie Check</span>
            </div>
            <p class="text-xs text-slate-500">
              Identity submitted ({{ kycData.latestRecord?.idType }}
              <span class="font-mono">{{ kycData.latestRecord?.idNumberMasked }}</span>). Take a
              clear, well-lit selfie looking straight at the camera.
            </p>

            <div
              v-if="cameraActive"
              class="overflow-hidden rounded-xl border border-slate-200 bg-slate-950"
            >
              <video ref="videoEl" autoplay playsinline class="mx-auto max-h-72 w-full object-cover" />
              <div class="flex justify-center gap-3 bg-slate-900 p-3">
                <button
                  type="button"
                  class="rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-600 cursor-pointer"
                  @click="captureFrame"
                >
                  Capture Selfie
                </button>
                <button
                  type="button"
                  class="rounded-lg border border-slate-600 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                  @click="stopCamera"
                >
                  Cancel
                </button>
              </div>
            </div>

            <div v-else-if="capturedSelfie" class="space-y-3">
              <img
                :src="capturedSelfie"
                alt="Captured liveness selfie"
                class="mx-auto max-h-64 rounded-xl border border-slate-200 object-cover"
              />
              <div class="flex items-center justify-center gap-3">
                <button
                  type="button"
                  class="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  @click="capturedSelfie = null"
                >
                  <RefreshCw class="h-3.5 w-3.5" />
                  <span>Retake</span>
                </button>
                <button
                  type="button"
                  :disabled="submittingLiveness"
                  class="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-5 py-2 text-xs font-semibold text-white hover:bg-sky-600 disabled:opacity-60 cursor-pointer"
                  @click="onSubmitLiveness"
                >
                  <Loader2 v-if="submittingLiveness" class="h-4 w-4 animate-spin" />
                  <span>{{ submittingLiveness ? "Verifying liveness..." : "Submit Liveness Check" }}</span>
                </button>
              </div>
            </div>

            <div v-else class="flex flex-wrap items-center gap-3">
              <button
                type="button"
                class="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-600 cursor-pointer"
                @click="startCamera"
              >
                <Camera class="h-4 w-4" />
                <span>Start Camera</span>
              </button>

              <label
                class="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Upload class="h-4 w-4" />
                <span>Upload Selfie Photo</span>
                <input type="file" accept="image/*" class="hidden" @change="onFileSelected" />
              </label>
            </div>
          </div>

          <!-- Step 1: Identity Document / BVN or NIN -->
          <form v-else class="space-y-4" @submit.prevent="onSubmitIdentity">
            <div class="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ShieldCheck class="h-4 w-4 text-sky-500" />
              <span>Step 1 of 2: Identity Verification ({{ auth.user?.countryCode }})</span>
            </div>

            <div v-if="isNigeria">
              <span class="block text-sm font-medium text-slate-700">Choose Nigerian ID type</span>
              <div class="mt-2 grid grid-cols-2 gap-3">
                <label
                  :class="[
                    'flex cursor-pointer items-center justify-center rounded-xl border p-3 text-sm font-medium transition-colors',
                    idType === 'BVN'
                      ? 'border-sky-500 bg-sky-50 text-sky-700'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50',
                  ]"
                >
                  <input v-model="idType" type="radio" value="BVN" class="sr-only" />
                  <span>BVN (11 digits)</span>
                </label>
                <label
                  :class="[
                    'flex cursor-pointer items-center justify-center rounded-xl border p-3 text-sm font-medium transition-colors',
                    idType === 'NIN'
                      ? 'border-sky-500 bg-sky-50 text-sky-700'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50',
                  ]"
                >
                  <input v-model="idType" type="radio" value="NIN" class="sr-only" />
                  <span>NIN (11 digits)</span>
                </label>
              </div>
            </div>

            <div v-else class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label for="kyc-id-type" class="block text-sm font-medium text-slate-700">
                  Document type
                </label>
                <select
                  id="kyc-id-type"
                  v-model="idType"
                  class="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                >
                  <option value="PASSPORT">Passport</option>
                  <option value="NATIONAL_ID">National ID</option>
                </select>
              </div>
              <div>
                <label for="kyc-dob" class="block text-sm font-medium text-slate-700">
                  Date of birth
                </label>
                <input
                  id="kyc-dob"
                  v-model="dateOfBirth"
                  type="date"
                  class="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label for="kyc-id-number" class="block text-sm font-medium text-slate-700">
                {{ idType }} Number
              </label>
              <input
                id="kyc-id-number"
                v-model="idNumber"
                type="text"
                required
                :placeholder="isNigeria ? 'Enter 11-digit number' : 'Enter document number'"
                class="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
              <p class="mt-1 text-xs text-slate-500">
                Your identity number is encrypted at rest and masked in all views.
              </p>
            </div>

            <button
              type="submit"
              :disabled="submittingIdentity"
              class="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-600 disabled:opacity-60 cursor-pointer transition-colors"
            >
              <Loader2 v-if="submittingIdentity" class="h-4 w-4 animate-spin" />
              <span>{{ submittingIdentity ? "Verifying identity..." : "Continue to Liveness" }}</span>
            </button>
          </form>
        </div>
      </template>
    </div>
  </AppShell>
</template>
