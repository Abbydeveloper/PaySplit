<script setup lang="ts">
withDefaults(
  defineProps<{
    size?: number;
    containerHeight?: string;
  }>(),
  {
    size: 112,
    containerHeight: "190px",
  }
);
</script>

<template>
  <div
    class="relative mx-auto flex w-full items-center justify-center overflow-visible"
    :style="{ height: containerHeight }"
  >
    <!-- Exactly 7 wider radial beams that softly blur/fade out and extend behind the title -->
    <div
      class="pointer-events-none absolute left-1/2 top-1/2 z-0 h-[380px] w-[380px] -translate-x-1/2 -translate-y-1/2 blur-[1.5px]"
      style="
        background: repeating-conic-gradient(
          from 11deg at 50% 50%,
          rgba(226, 232, 240, 0.58) 0deg 30deg,
          transparent 30deg 51.4286deg
        );
        mask-image: radial-gradient(
          circle at center,
          rgba(0, 0, 0, 0.95) 0%,
          rgba(0, 0, 0, 0.85) 38%,
          rgba(0, 0, 0, 0.38) 56%,
          transparent 72%
        );
        -webkit-mask-image: radial-gradient(
          circle at center,
          rgba(0, 0, 0, 0.95) 0%,
          rgba(0, 0, 0, 0.85) 38%,
          rgba(0, 0, 0, 0.38) 56%,
          transparent 72%
        );
      "
      aria-hidden="true"
    />

    <!-- Exact black-to-PaySplit-blue gradient circle with bold rounded white checkmark -->
    <svg
      :width="size"
      :height="size"
      viewBox="0 0 112 112"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      class="relative z-10 shrink-0"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="psSuccessCircleGrad" x1="56" y1="0" x2="56" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#000000" />
          <stop offset="28%" stop-color="#061421" />
          <stop offset="62%" stop-color="#144D7A" />
          <stop offset="100%" stop-color="#33A7F5" />
        </linearGradient>
      </defs>
      <circle cx="56" cy="56" r="56" fill="url(#psSuccessCircleGrad)" />
      <path
        d="M35.5 58.5L49.5 72.5L78 44"
        stroke="#FFFFFF"
        stroke-width="14"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  </div>
</template>
