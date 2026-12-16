<script setup lang="ts">
import BrandLogo from "./BrandLogo.vue";

defineProps<{
  title: string;
  subtitle?: string;
}>();
</script>

<template>
  <div
    class="relative min-h-screen w-full overflow-hidden bg-[#070D19] flex flex-col justify-between px-4 py-8 sm:px-6"
  >
    <!-- Subtle azure ambient glow matching PaySplit Figma backdrop -->
    <div
      class="pointer-events-none absolute -top-32 left-1/2 h-96 w-[38rem] -translate-x-1/2 rounded-full bg-sky-500/20 blur-3xl"
      aria-hidden="true"
    />

    <header class="relative z-10 mx-auto w-full max-w-6xl flex items-center justify-between">
      <RouterLink to="/" class="focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-lg">
        <BrandLogo show-wordmark light size="sm" />
      </RouterLink>
      <div class="flex items-center gap-3 text-sm">
        <RouterLink
          to="/login"
          class="text-slate-300 hover:text-white transition-colors px-3 py-1.5"
        >
          Sign in
        </RouterLink>
        <RouterLink
          to="/register"
          class="rounded-lg bg-sky-500 px-3.5 py-1.5 font-medium text-white hover:bg-sky-400 transition-colors"
        >
          Get started
        </RouterLink>
      </div>
    </header>

    <main class="relative z-10 my-8 flex flex-1 items-center justify-center">
      <section
        class="w-full max-w-md rounded-2xl bg-white p-7 sm:p-8 shadow-2xl ring-1 ring-slate-900/10"
      >
        <div class="flex flex-col items-center text-center">
          <BrandLogo size="md" />
          <h1 class="mt-4 text-xl font-semibold tracking-tight text-slate-900">
            {{ title }}
          </h1>
          <p v-if="subtitle" class="mt-1.5 text-sm text-slate-500">
            {{ subtitle }}
          </p>
        </div>

        <div class="mt-6">
          <slot />
        </div>
      </section>
    </main>

    <footer class="relative z-10 text-center text-xs text-slate-500">
      PaySplit · Automated salary distribution in test mode
    </footer>
  </div>
</template>
