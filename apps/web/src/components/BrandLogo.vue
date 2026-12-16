<script setup lang="ts">
withDefaults(
  defineProps<{
    showWordmark?: boolean;
    light?: boolean;
    size?: "sm" | "md" | "lg";
  }>(),
  {
    showWordmark: false,
    light: false,
    size: "md",
  }
);
</script>

<template>
  <span class="inline-flex items-center gap-2.5 select-none">
    <span
      :class="[
        'inline-flex items-center justify-center rounded-full bg-slate-950 text-white ring-1 ring-slate-800/30',
        size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9',
      ]"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        :class="size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-6 w-6' : 'h-5 w-5'"
        aria-hidden="true"
      >
        <path
          d="M7 17L17 7M8.5 7H17V15.5"
          stroke="currentColor"
          stroke-width="2.4"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </span>
    <span
      v-if="showWordmark"
      :class="[
        'font-semibold tracking-tight',
        size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-lg',
        light ? 'text-white' : 'text-slate-900',
      ]"
    >
      PaySplit
    </span>
  </span>
</template>
