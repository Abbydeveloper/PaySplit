<script setup lang="ts">
import { X } from "lucide-vue-next";
import { RouterLink } from "vue-router";
import BrandLogo from "./BrandLogo.vue";

defineProps<{
  title?: string;
  subtitle?: string;
  wide?: boolean;
  hideHeader?: boolean;
  hideClose?: boolean;
}>();
</script>

<template>
  <div class="relative min-h-screen w-full overflow-x-hidden bg-[#04060A] flex items-center justify-center px-4 py-8 sm:px-6">
    <!-- Blurred PaySplit Landing Hero Backdrop matching Figma Authentication screens -->
    <div
      class="pointer-events-none fixed inset-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      <div
        class="h-full w-full blur-[7px] scale-[1.04] brightness-[0.82]"
        style="
          background:
            radial-gradient(ellipse 68% 62% at 6% 96%, rgba(41, 134, 196, 0.72) 0%, rgba(20, 67, 98, 0.42) 38%, rgba(4, 6, 10, 0) 70%),
            radial-gradient(ellipse 46% 36% at 88% 8%, rgba(20, 67, 98, 0.24) 0%, rgba(4, 6, 10, 0) 68%),
            linear-gradient(180deg, #05070b 0%, #04060a 56%, #07131f 100%);
        "
      >
        <div class="mx-auto flex h-full w-full max-w-[1440px] flex-col px-6 sm:px-10 lg:px-[52px]">
          <div class="flex items-center justify-between pt-6 pb-4">
            <BrandLogo show-wordmark light size="sm" />
            <div class="hidden md:flex items-center gap-10 text-[15px] text-white/80">
              <span>About PaySplit</span>
              <span>Blog</span>
              <span>Contact</span>
            </div>
            <div class="hidden md:flex items-center gap-4">
              <span class="text-[14px] text-white/85">Login →</span>
              <span class="rounded-[10px] bg-[#33A7F5] px-5 py-2.5 text-[14px] font-medium text-white">
                Get Started →
              </span>
            </div>
          </div>

          <div class="flex flex-1 items-center justify-between pt-8">
            <div class="max-w-[560px]">
              <p
                class="font-normal text-[48px] leading-[46px] lg:text-[70px] lg:leading-[61px] text-white/95"
                style="font-family: 'Arimo', Arial, sans-serif"
              >
                <span class="block">We automate</span>
                <span class="block">salary partitions</span>
                <span class="block">that ignite</span>
                <span class="block">financial clarity.</span>
              </p>
            </div>
            <div class="hidden lg:flex w-[76%] -ml-[20%] items-end justify-end">
              <img
                src="/hero-laptop.png"
                alt=""
                class="block w-full max-w-[1120px] max-h-[calc(100vh-110px)] h-auto object-contain object-right-bottom"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- Subtle dark scrim so the white modal pops crisply -->
      <div class="absolute inset-0 bg-black/30" />
    </div>

    <!-- Centered White Modal Card -->
    <main class="relative z-10 flex w-full items-center justify-center">
      <section
        :class="[
          'relative w-full overflow-hidden rounded-[20px] bg-white shadow-[0_24px_64px_rgba(0,0,0,0.42)]',
          wide ? 'max-w-[803px] px-6 py-8 sm:px-10 sm:py-10' : 'max-w-[540px] px-6 py-8 sm:px-9 sm:py-9',
        ]"
      >
        <RouterLink
          v-if="!hideClose"
          to="/app"
          aria-label="Close and return to app"
          class="absolute right-6 top-6 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#5F5F5F] hover:bg-[#F5F5F5] hover:text-[#111827] transition-colors"
        >
          <X class="h-5 w-5" />
        </RouterLink>

        <div v-if="!hideHeader" class="flex flex-col items-center text-center">
          <!-- Figma PaySplit Emblem: rounded octagon split by protruding diagonal slash -->
          <svg
            width="48"
            height="48"
            viewBox="0 0 48 48"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            class="shrink-0"
          >
            <defs>
              <clipPath id="ps-auth-emblem-clip">
                <path
                  d="M17.5 7H30.5Q33 7 34.8 8.8L39.2 13.2Q41 15 41 17.5V30.5Q41 33 39.2 34.8L34.8 39.2Q33 41 30.5 41H17.5Q15 41 13.2 39.2L8.8 34.8Q7 33 7 30.5V17.5Q7 15 8.8 13.2L13.2 8.8Q15 7 17.5 7Z"
                />
              </clipPath>
            </defs>
            <!-- Protruding black diagonal stems outside the octagon -->
            <path
              d="M7.5 40.5L40.5 7.5"
              stroke="#050505"
              stroke-width="3.6"
              stroke-linecap="round"
            />
            <!-- Rounded black octagon -->
            <path
              d="M17.5 7H30.5Q33 7 34.8 8.8L39.2 13.2Q41 15 41 17.5V30.5Q41 33 39.2 34.8L34.8 39.2Q33 41 30.5 41H17.5Q15 41 13.2 39.2L8.8 34.8Q7 33 7 30.5V17.5Q7 15 8.8 13.2L13.2 8.8Q15 7 17.5 7Z"
              fill="#050505"
            />
            <!-- White diagonal split clipped strictly inside the octagon -->
            <path
              d="M7.5 40.5L40.5 7.5"
              stroke="#FFFFFF"
              stroke-width="3.6"
              clip-path="url(#ps-auth-emblem-clip)"
            />
          </svg>

          <h1
            v-if="title"
            class="mt-5 text-[24px] leading-[32px] font-semibold tracking-[-0.015em] text-[#111827]"
          >
            {{ title }}
          </h1>
          <p v-if="subtitle" class="mt-1.5 text-[14px] leading-[20px] text-[#7C7C7C]">
            {{ subtitle }}
          </p>
        </div>

        <div :class="hideHeader ? '' : 'mt-7'">
          <slot />
        </div>
      </section>
    </main>
  </div>
</template>
