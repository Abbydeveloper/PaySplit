<script setup lang="ts">
import { useId } from "vue";

withDefaults(
  defineProps<{
    showWordmark?: boolean;
    light?: boolean;
    darkBadge?: boolean;
    size?: "sm" | "md" | "lg";
  }>(),
  {
    showWordmark: false,
    light: false,
    darkBadge: false,
    size: "md",
  }
);

const clipId = `ps-logo-clip-${useId()}`;
</script>

<template>
  <span class="inline-flex items-center gap-2 select-none">
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      :class="[
        'shrink-0',
        size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-10 w-10' : 'h-8 w-8',
      ]"
      aria-hidden="true"
    >
      <defs>
        <mask :id="clipId">
          <rect width="48" height="48" fill="white" />
          <path
            d="M11 37L37 11"
            stroke="black"
            stroke-width="3.6"
          />
        </mask>
      </defs>
      <!-- Protruding diagonal tips outside the octagon -->
      <path
        d="M7.5 40.5L13 35M35 13L40.5 7.5"
        :stroke="darkBadge ? '#050505' : '#33A7F5'"
        stroke-width="3.6"
        stroke-linecap="round"
      />
      <!-- Rounded octagon with clean diagonal split cutout -->
      <path
        d="M17.5 7H30.5Q33 7 34.8 8.8L39.2 13.2Q41 15 41 17.5V30.5Q41 33 39.2 34.8L34.8 39.2Q33 41 30.5 41H17.5Q15 41 13.2 39.2L8.8 34.8Q7 33 7 30.5V17.5Q7 15 8.8 13.2L13.2 8.8Q15 7 17.5 7Z"
        :fill="darkBadge ? '#050505' : '#33A7F5'"
        :mask="`url(#${clipId})`"
      />
    </svg>
    <span
      v-if="showWordmark"
      :class="[
        'font-semibold tracking-tight',
        size === 'sm' ? 'text-[15px]' : size === 'lg' ? 'text-xl' : 'text-base',
        light ? 'text-white' : 'text-[#111827]',
      ]"
    >
      Paysplit
    </span>
  </span>
</template>
