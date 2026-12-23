<script setup lang="ts">
import { ArrowRight, Menu, X } from "lucide-vue-next";
import { ref } from "vue";
import { RouterLink } from "vue-router";
import BrandLogo from "@/components/BrandLogo.vue";

const mobileNavOpen = ref(false);
</script>

<template>
  <!-- Flush full-bleed dark hero canvas (edge-to-edge on all screens) -->
  <div
    class="relative m-0 p-0 min-h-screen w-full overflow-hidden text-white flex flex-col select-none"
    style="
      font-family: 'Arimo', Arial, sans-serif;
      background:
        radial-gradient(58% 68% at 14% 92%, rgba(15, 56, 84, 0.85) 0%, rgba(4, 15, 22, 0.45) 52%, rgba(0, 0, 0, 0) 100%),
        linear-gradient(90deg, #000000 0%, #06090d 65%, #0c0c0c 100%);
    "
  >
    <!-- Small/Medium Screen Background MacBook (Paystack-style hero backdrop on < lg) -->
    <div
      aria-hidden="true"
      class="pointer-events-none absolute inset-0 z-0 flex items-end justify-end overflow-hidden lg:hidden"
    >
      <img
        src="/hero-laptop.png"
        alt=""
        class="w-[135%] max-w-none translate-x-[18%] translate-y-[4%] sm:w-[95%] sm:translate-x-[10%] object-contain object-right-bottom opacity-35 sm:opacity-45"
      />
      <div
        class="absolute inset-0 bg-gradient-to-r from-black/80 via-black/45 to-black/15"
      />
    </div>

    <!-- Centered responsive shell capped at 1440px with strictly equal horizontal padding -->
    <div
      class="relative z-10 mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-between px-6 sm:px-10 lg:px-[52px]"
    >
      <!-- Top Navigation (separate block above hero body — laptop never overlaps navbar) -->
      <header class="relative z-30 flex w-full items-center justify-between pt-[22px] pb-[18px]">
        <RouterLink to="/" class="focus:outline-none shrink-0">
          <BrandLogo show-wordmark light size="sm" />
        </RouterLink>

        <nav class="hidden md:flex items-center gap-10 text-[14px] font-normal text-white/85">
          <RouterLink to="/#company" class="hover:text-white transition-colors">About PaySplit</RouterLink>
          <RouterLink to="/#blog" class="hover:text-white transition-colors">Blog</RouterLink>
          <RouterLink to="/#contact" class="hover:text-white transition-colors">Contact</RouterLink>
        </nav>

        <div class="hidden md:flex items-center gap-6 text-[14px] shrink-0">
          <RouterLink
            to="/login"
            class="inline-flex items-center gap-1.5 font-normal text-white/90 hover:text-white transition-colors"
          >
            <span>Login</span>
            <ArrowRight class="h-3.5 w-3.5" />
          </RouterLink>
          <RouterLink
            to="/register"
            class="inline-flex items-center gap-2 rounded-xl bg-[#33A7F5] px-6 py-3 font-normal text-white shadow-lg shadow-[#33A7F5]/20 hover:bg-[#2986C4] transition-colors"
          >
            <span>Get Started</span>
            <ArrowRight class="h-3.5 w-3.5" />
          </RouterLink>
        </div>

        <!-- Mobile hamburger toggle (Paystack-style clean small-screen header) -->
        <button
          type="button"
          class="inline-flex md:hidden items-center justify-center rounded-lg p-2 text-white/90 hover:bg-white/10"
          aria-label="Toggle navigation"
          @click="mobileNavOpen = !mobileNavOpen"
        >
          <X v-if="mobileNavOpen" class="h-6 w-6" />
          <Menu v-else class="h-6 w-6" />
        </button>
      </header>

      <!-- Mobile Dropdown Menu -->
      <div
        v-if="mobileNavOpen"
        class="relative z-30 mb-4 rounded-2xl border border-white/10 bg-[#0A0F16]/95 p-5 backdrop-blur-md md:hidden"
      >
        <div class="flex flex-col gap-3.5 text-[15px] text-white/85">
          <RouterLink to="/#company" class="py-1 hover:text-white" @click="mobileNavOpen = false">
            About PaySplit
          </RouterLink>
          <RouterLink to="/#blog" class="py-1 hover:text-white" @click="mobileNavOpen = false">
            Blog
          </RouterLink>
          <RouterLink to="/#contact" class="py-1 hover:text-white" @click="mobileNavOpen = false">
            Contact
          </RouterLink>
          <div class="mt-2 flex flex-col gap-2.5 border-t border-white/10 pt-3.5">
            <RouterLink
              to="/login"
              class="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 py-2.5 text-sm font-medium text-white"
              @click="mobileNavOpen = false"
            >
              <span>Login</span>
              <ArrowRight class="h-3.5 w-3.5" />
            </RouterLink>
            <RouterLink
              to="/register"
              class="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#33A7F5] py-2.5 text-sm font-medium text-white"
              @click="mobileNavOpen = false"
            >
              <span>Get Started</span>
              <ArrowRight class="h-3.5 w-3.5" />
            </RouterLink>
          </div>
        </div>
      </div>

      <!-- Hero Body: Clean focused mobile layout (hides laptop like Paystack), 2-column desktop layout capped at 1440px -->
      <main
        class="relative z-10 flex flex-1 flex-col justify-center py-12 lg:flex-row lg:items-end lg:justify-between lg:py-0 lg:pt-4"
      >
        <!-- Left Column: Exact Arimo Regular 70px / 61px line-height / 0 letter-spacing on desktop -->
        <div class="relative z-20 shrink-0 lg:w-[44%] lg:self-center lg:pb-16">
          <h1
            class="font-normal text-[42px] leading-[40px] sm:text-[56px] sm:leading-[52px] lg:text-[70px] lg:leading-[61px] tracking-[0px] text-white"
            style="font-family: 'Arimo', Arial, sans-serif; font-weight: 400; letter-spacing: 0"
          >
            We automate<br />
            salary partitions<br />
            that ignite<br />
            financial clarity.
          </h1>

          <!-- Mobile Primary CTA row (shown when desktop nav CTA is collapsed) -->
          <div class="mt-8 flex flex-wrap items-center gap-3 md:hidden">
            <RouterLink
              to="/register"
              class="inline-flex items-center gap-2 rounded-xl bg-[#33A7F5] px-6 py-3 text-[15px] font-medium text-white shadow-lg shadow-[#33A7F5]/20 hover:bg-[#2986C4] transition-colors"
            >
              <span>Get Started</span>
              <ArrowRight class="h-4 w-4" />
            </RouterLink>
            <RouterLink
              to="/login"
              class="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-5 py-3 text-[15px] font-normal text-white/90 hover:bg-white/5 transition-colors"
            >
              <span>Login</span>
              <ArrowRight class="h-4 w-4" />
            </RouterLink>
          </div>

          <!-- Store Badges -->
          <div class="mt-8 flex flex-wrap items-center gap-3.5">
            <RouterLink
              to="/register"
              class="inline-flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#0A0E14]/90 px-4 py-2.5 sm:px-5 hover:bg-[#141B24] transition-colors"
            >
              <svg
                class="h-5 w-5 sm:h-6 sm:w-6 fill-current text-white"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.96 6.32c.67-.81 1.12-1.94 1-3.07-.96.04-2.13.64-2.82 1.45-.61.71-1.15 1.86-1 2.97 1.07.08 2.15-.54 2.82-1.35z"
                />
              </svg>
              <span class="flex flex-col leading-tight text-left">
                <span class="text-[10px] text-white/65">Download on the</span>
                <span class="text-[14px] sm:text-[15px] font-semibold text-white">App Store</span>
              </span>
            </RouterLink>

            <RouterLink
              to="/register"
              class="inline-flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#0A0E14]/90 px-4 py-2.5 sm:px-5 hover:bg-[#141B24] transition-colors"
            >
              <svg
                class="h-4 w-4 sm:h-5 sm:w-5 fill-current text-white"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  d="M3.609 1.814L13.792 12 3.61 22.186a.996.996 0 0 1-.61-.92V2.734a1 1 0 0 1 .609-.92zm10.89 10.893l2.302 2.302-10.937 6.333 8.635-8.635zm3.199-3.198l2.807 1.626a1 1 0 0 1 0 1.73l-2.808 1.626L15.206 12l2.492-2.491zM5.864 2.658L16.8 8.99l-2.302 2.302-8.634-8.634z"
                />
              </svg>
              <span class="flex flex-col leading-tight text-left">
                <span class="text-[10px] text-white/65">Download on the</span>
                <span class="text-[14px] sm:text-[15px] font-semibold text-white">Google play</span>
              </span>
            </RouterLink>
          </div>
        </div>

        <!-- Right Column: Foreground MacBook Element (true Figma scale, strictly capped below navbar) -->
        <div
          class="hidden lg:flex relative z-10 w-[80%] -ml-[24%] items-end justify-end"
        >
          <img
            src="/hero-laptop.png"
            alt="Paysplit Dashboard on MacBook"
            class="block w-full max-w-[1180px] max-h-[calc(100vh-110px)] h-auto object-contain object-right-bottom"
          />
        </div>
      </main>
    </div>
  </div>
</template>
