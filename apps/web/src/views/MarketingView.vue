<script setup lang="ts">
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Menu,
  MessageSquare,
  ShieldCheck,
  Wifi,
  X,
} from "lucide-vue-next";
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import BrandLogo from "@/components/BrandLogo.vue";
import { ApiError, apiFetch } from "@/lib/api";

const mobileNavOpen = ref(false);
const activeSection = ref("#home");
const currentYear = new Date().getFullYear();

const navLinks = [
  { label: "Home", href: "#home" },
  { label: "Company", href: "#company" },
  { label: "Blog", href: "#blog" },
  { label: "Pricing", href: "#pricing" },
  { label: "Contact", href: "#contact" },
];

function scrollToSection(href: string) {
  mobileNavOpen.value = false;
  activeSection.value = href;
  const el = document.getElementById(href.replace(/^#/, ""));
  if (el) {
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    history.replaceState(null, "", href);
  }
}

const simulatedSalary = ref(850000);

const simulatorSplits = computed(() => {
  const salary = simulatedSalary.value;
  const rent = Math.min(200000, Math.round(salary * 0.28));
  const emergency = Math.round(salary * 0.2);
  const family = Math.round(salary * 0.1);
  const bills = Math.round(salary * 0.12);
  const remainder = Math.max(0, salary - rent - emergency - family - bills);
  const pct = (v: number) => Math.round((v / salary) * 100);
  return [
    { label: "Rent Reserve Vault", rule: "Fixed • Priority #1", amount: rent, pct: pct(rent), barClass: "bg-[#33A7F5]" },
    { label: "Emergency Savings Vault", rule: "20% • Priority #2", amount: emergency, pct: pct(emergency), barClass: "bg-[#16A34A]" },
    { label: "Family Beneficiary Payout", rule: "10% • Bank Transfer", amount: family, pct: pct(family), barClass: "bg-[#6366F1]" },
    { label: "Utilities & Bills Vault", rule: "12% • Priority #4", amount: bills, pct: pct(bills), barClass: "bg-[#64748B]" },
    { label: "Unallocated Spendable", rule: "Salary Remainder", amount: remainder, pct: pct(remainder), barClass: "bg-[#0B0D10]" },
  ];
});

function formatNaira(amount: number) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(amount);
}

interface BlogPost {
  id: string;
  tag: string;
  readTime: string;
  date: string;
  title: string;
  excerpt: string;
  body: string[];
}

const blogPosts: BlogPost[] = [
  {
    id: "payday-automation",
    tag: "Automation",
    readTime: "4 min read",
    date: "Dec 18, 2026",
    title: "Why Manual Budgeting Breaks on Payday — And How Split Rules Fix It",
    excerpt:
      "Willpower fades within 48 hours of a salary alert. Automating fixed and percentage partitions before you spend changes everything.",
    body: [
      "Most people do not fail at saving because they lack discipline — they fail because their salary lands in a single spending pool alongside rent, groceries, impulse transfers, and recurring bills.",
      "With PaySplit, your employer pays into your dedicated PaySplit NUBAN. The moment funds settle, your priority-ordered rules fire automatically: rent goes to your Rent Reserve vault, 20% routes to Emergency Savings, and family support transfers straight to their bank accounts.",
      "Whatever remains in your salary account is genuinely guilt-free spending money — backed by a double-entry ledger and instant PDF receipts for every kobo.",
    ],
  },
  {
    id: "50-30-20-nigeria",
    tag: "Personal Finance",
    readTime: "5 min read",
    date: "Dec 11, 2026",
    title: "Adapting the 50/30/20 Salary Rule for Modern Nigerian Earners",
    excerpt:
      "Combining fixed rent targets with flexible percentage rules protects your cash flow even when bonuses or side income fluctuate.",
    body: [
      "Classic percentage rules struggle when major costs like annual rent or school fees are fixed in Naira while monthly take-home pay varies with overtime, commissions, or FX adjustments.",
      "PaySplit lets you blend Fixed Rules (executed first by priority) with Percentage Rules for everything else. Lock in your monthly rent set-aside first, then allocate percentages toward savings targets and beneficiaries.",
      "If a smaller deposit arrives, PaySplit skips rules that exceed your available balance rather than overdrawing your account — and records every decision transparently.",
    ],
  },
  {
    id: "double-entry-trust",
    tag: "Engineering",
    readTime: "3 min read",
    date: "Dec 04, 2026",
    title: "Inside PaySplit: Double-Entry Ledgering & Idempotent Payouts",
    excerpt:
      "How we guarantee every salary partition balances to the last kobo with zero duplicate transfers and instant audit trails.",
    body: [
      "Every credit, vault allocation, and bank disbursement inside PaySplit is recorded as an immutable double-entry ledger journal in kobo, so debits and credits always net to zero.",
      "Idempotency keys guard both automatic webhook-triggered splits and manual executions, so network retries can never double-pay a beneficiary.",
      "Users can download verifiable PDF receipts for individual payouts or full CSV and PDF account statements at any time.",
    ],
  },
];

const activePost = ref<BlogPost | null>(null);

const contactName = ref("");
const contactEmail = ref("");
const contactMessage = ref("");
const contactSubmitted = ref(false);
const contactSending = ref(false);
const contactError = ref("");
const lastSubmittedEmail = ref("");

async function submitContact() {
  const name = contactName.value.trim();
  const email = contactEmail.value.trim();
  const message = contactMessage.value.trim();
  if (!name || !email || !message || contactSending.value) {
    return;
  }
  contactSending.value = true;
  contactError.value = "";
  try {
    await apiFetch<{ sent: boolean }>("/contact", {
      method: "POST",
      skipAuthRetry: true,
      body: JSON.stringify({ name, email, message }),
    });
    lastSubmittedEmail.value = email;
    contactSubmitted.value = true;
    contactName.value = "";
    contactEmail.value = "";
    contactMessage.value = "";
  } catch (err) {
    contactError.value =
      err instanceof ApiError
        ? err.message
        : "Unable to send your message right now. Please try again shortly.";
  } finally {
    contactSending.value = false;
  }
}
</script>

<template>
  <div
    class="min-h-screen w-full overflow-x-hidden bg-[#F7F9FC] text-[#111111] antialiased selection:bg-[#33A7F5]/20"
    style="font-family: 'Plus Jakarta Sans', 'Arimo', sans-serif"
  >
    <main>
    <!-- ================================================================
         ABOVE-THE-FOLD HERO — PIXEL-MATCHED TO FIGMA (node-id=6012-24685)
         ================================================================ -->
    <section
      id="home"
      class="relative flex flex-col overflow-hidden bg-[#ECEFF4]"
    >
      <!-- Exact Figma Diagonal Studio Light Shafts & Silvery Shadow Backdrop -->
      <div
        aria-hidden="true"
        class="pointer-events-none absolute inset-0"
        style="
          background:
            linear-gradient(
              118deg,
              #e3e8f0 0%,
              #eef2f7 14%,
              #ffffff 24%,
              #e7ecf3 36%,
              #f6f8fb 47%,
              #dce3ec 56%,
              #ffffff 64%,
              #eef2f7 74%,
              #dde3ec 88%,
              #e8edf4 100%
            );
        "
      />
      <!-- Soft Diagonal Specular Studio Beam Overlay -->
      <div
        aria-hidden="true"
        class="pointer-events-none absolute -top-24 left-[36%] h-[135%] w-[260px] rotate-[24deg] bg-gradient-to-r from-transparent via-white/90 to-transparent opacity-90 blur-[26px]"
      />
      <div
        aria-hidden="true"
        class="pointer-events-none absolute -top-32 left-[60%] h-[140%] w-[220px] rotate-[24deg] bg-gradient-to-r from-transparent via-white/85 to-transparent opacity-80 blur-[32px]"
      />
      <div
        aria-hidden="true"
        class="pointer-events-none absolute -top-20 left-[12%] h-[130%] w-[200px] rotate-[24deg] bg-gradient-to-r from-transparent via-white/75 to-transparent opacity-70 blur-[30px]"
      />

      <!-- Exact Figma Dual High-Contrast Studio Shadows Behind the 3 Cards -->
      <!-- Left Vivid Sky-Blue Ambient Halo -->
      <div
        aria-hidden="true"
        class="pointer-events-none absolute -bottom-16 left-[4%] h-[480px] w-[620px] rounded-full opacity-90 blur-[85px] sm:left-[10%]"
        style="
          background: radial-gradient(
            ellipse at center,
            rgba(38, 166, 255, 0.85) 0%,
            rgba(86, 187, 255, 0.55) 42%,
            rgba(160, 218, 255, 0.18) 68%,
            rgba(255, 255, 255, 0) 82%
          );
        "
      />
      <!-- Right Deep Charcoal-Black Studio Shadow Bloom -->
      <div
        aria-hidden="true"
        class="pointer-events-none absolute -bottom-10 right-[4%] h-[500px] w-[660px] rounded-full opacity-90 blur-[85px] sm:right-[10%]"
        style="
          background: radial-gradient(
            ellipse at center,
            rgba(12, 15, 20, 0.88) 0%,
            rgba(24, 29, 38, 0.62) 40%,
            rgba(45, 52, 64, 0.22) 66%,
            rgba(255, 255, 255, 0) 82%
          );
        "
      />

      <!-- Transparent Floating Header (Matches Figma Top Bar Exactly) -->
      <header class="relative z-30 mx-auto flex w-full max-w-[1360px] items-center justify-between px-6 pt-7 pb-4 sm:px-10 lg:px-14">
        <a href="#home" class="shrink-0 focus:outline-none" @click.prevent="scrollToSection('#home')">
          <BrandLogo show-wordmark size="sm" />
        </a>

        <nav class="hidden md:flex items-center gap-9 text-[14px]">
          <a
            v-for="link in navLinks"
            :key="link.href"
            :href="link.href"
            :class="[
              'transition-colors',
              activeSection === link.href
                ? 'font-semibold text-[#111111]'
                : 'font-normal text-[#667085] hover:text-[#111111]',
            ]"
            @click.prevent="scrollToSection(link.href)"
          >
            {{ link.label }}
          </a>
        </nav>

        <div class="hidden md:flex items-center">
          <RouterLink
            to="/app"
            class="inline-flex items-center gap-2 rounded-[10px] bg-[#0B0D10] px-5 py-3 text-[13px] font-medium text-white shadow-[0_8px_20px_rgba(11,13,16,0.18)] transition-all hover:bg-[#1E232B]"
          >
            <span>Get Started</span>
            <ArrowRight class="h-3.5 w-3.5" />
          </RouterLink>
        </div>

        <button
          type="button"
          class="inline-flex md:hidden items-center justify-center rounded-lg p-2 text-[#111111] hover:bg-black/5"
          aria-label="Toggle menu"
          @click="mobileNavOpen = !mobileNavOpen"
        >
          <X v-if="mobileNavOpen" class="h-6 w-6" />
          <Menu v-else class="h-6 w-6" />
        </button>
      </header>

      <!-- Mobile Dropdown -->
      <div
        v-if="mobileNavOpen"
        class="relative z-30 mx-6 mb-4 rounded-2xl border border-black/10 bg-white/95 p-5 shadow-xl backdrop-blur md:hidden"
      >
        <div class="flex flex-col gap-3 text-[15px] text-[#344054]">
          <a
            v-for="link in navLinks"
            :key="link.href"
            :href="link.href"
            class="py-1 font-medium hover:text-[#111111]"
            @click.prevent="scrollToSection(link.href)"
          >
            {{ link.label }}
          </a>
          <RouterLink
            to="/app"
            class="mt-2 inline-flex items-center justify-center gap-2 rounded-[10px] bg-[#0B0D10] px-5 py-3 text-[14px] font-medium text-white"
            @click="mobileNavOpen = false"
          >
            <span>Get Started</span>
            <ArrowRight class="h-4 w-4" />
          </RouterLink>
        </div>
      </div>

      <!-- Center Headline + Subtitle + Buttons (Exact Figma Composition) -->
      <div class="relative z-20 mx-auto flex w-full max-w-[1080px] flex-col items-center px-5 pt-8 pb-4 text-center sm:pt-12 lg:pt-14">
        <div class="relative inline-flex flex-col items-center">
          <h1
            class="relative z-10 text-[38px] leading-[1.06] tracking-[-0.03em] text-[#111111] sm:text-[62px] lg:text-[84px]"
            style="font-weight: 200"
          >
            <span class="block px-3 sm:px-6">Manage Your Finances</span>
            <span class="block">Easier Than Ever</span>
          </h1>
        </div>

        <p class="mt-6 max-w-[540px] text-[14px] leading-[1.65] text-[#667085] sm:text-[15px]">
          Automate your salary partitions the moment payday lands. Split income into savings
          vaults, rent reserves, and verified beneficiaries with zero manual transfers.
        </p>

        <div class="mt-8 flex items-center justify-center gap-3.5">
          <RouterLink
            to="/app"
            class="inline-flex items-center gap-2 rounded-[10px] bg-[#0B0D10] px-6 py-3.5 text-[13px] font-medium text-white shadow-[0_12px_26px_rgba(11,13,16,0.22)] transition-all hover:-translate-y-0.5 hover:bg-[#1E232B]"
          >
            <span>Get Started</span>
            <ArrowRight class="h-3.5 w-3.5" />
          </RouterLink>
          <a
            href="#company"
            class="inline-flex items-center gap-2 rounded-[10px] border border-black/[0.08] bg-white/55 px-6 py-3.5 text-[13px] font-medium text-[#111111] backdrop-blur-md transition-all hover:bg-white/85"
            @click.prevent="scrollToSection('#company')"
          >
            <span>Learn More</span>
            <ArrowRight class="h-3.5 w-3.5 text-[#525866]" />
          </a>
        </div>
      </div>

      <!-- Bottom 3 Overlapping Minimal Cards (Exact Figma Layout) -->
      <div class="relative z-20 mx-auto mt-8 flex w-full max-w-[1060px] items-end justify-center px-4 pt-2 sm:mt-10 sm:px-8 lg:mt-12">
        <!-- Left Sky-Blue Glassmorphic Card -->
        <div
          class="hidden sm:flex relative z-10 -mr-14 h-[185px] w-[320px] flex-col justify-between rounded-t-[24px] border border-b-0 border-white/65 bg-gradient-to-br from-[#89CEF9]/85 via-[#68BFF8]/90 to-[#48AEF6] p-7 text-white shadow-[0_-10px_40px_rgba(51,167,245,0.25)] backdrop-blur-md lg:h-[205px] lg:w-[360px]"
        >
          <div class="flex items-center gap-2.5">
            <span class="relative flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#48AEF6]">
              <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none">
                <circle cx="12" cy="12" r="10" fill="currentColor" opacity="0.15" />
                <path d="M5 19L19 5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
              </svg>
            </span>
            <span class="text-[19px] font-medium tracking-tight text-white">Paysplit</span>
          </div>
        </div>

        <!-- Center Pure White Elevated Card -->
        <div
          class="relative z-20 flex h-[225px] w-full max-w-[440px] flex-col justify-between rounded-t-[26px] border border-b-0 border-black/[0.04] bg-white px-8 pt-8 pb-6 text-[#111111] shadow-[0_-18px_60px_rgba(15,23,42,0.16)] sm:h-[255px] sm:w-[460px]"
        >
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-3">
              <span class="flex h-9 w-9 items-center justify-center rounded-full bg-[#0B0D10] text-white">
                <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none">
                  <path d="M5 19L19 5" stroke="white" stroke-width="2.5" stroke-linecap="round" />
                </svg>
              </span>
              <span class="text-[22px] font-semibold tracking-tight text-[#111111]">Paysplit</span>
            </div>
            <Wifi class="h-6 w-6 rotate-90 text-[#111111]" />
          </div>

          <div class="pt-8">
            <p class="text-[13px] font-normal text-[#526071]">Card Number</p>
            <p class="mt-1.5 font-mono text-[20px] font-semibold tracking-[0.14em] text-[#111111]">
              4532 •••• •••• 0231
            </p>
          </div>
        </div>

        <!-- Right Metallic Dark Charcoal Card -->
        <div
          class="hidden sm:flex relative z-10 -ml-14 h-[185px] w-[320px] flex-col justify-between rounded-t-[24px] border border-b-0 border-white/30 bg-gradient-to-br from-[#6A6E75]/90 via-[#4B4F55] to-[#2B2E33] p-7 text-white shadow-[0_-10px_40px_rgba(11,13,16,0.28)] lg:h-[205px] lg:w-[360px]"
        >
          <div class="flex justify-end">
            <Wifi class="h-6 w-6 rotate-90 text-white/90" />
          </div>
        </div>
      </div>
    </section>

    <!-- ================================================================
         SECTION 2: COMPANY — WHY PAYSPLIT (MATCHING MINIMALIST SYSTEM)
         ================================================================ -->
    <section id="company" class="scroll-mt-8 bg-white py-24 sm:py-28">
      <div class="mx-auto max-w-[1160px] px-6 sm:px-10">
        <div class="mx-auto max-w-[700px] text-center">
          <p class="text-[13px] font-medium uppercase tracking-[0.14em] text-[#667085]">About PaySplit</p>
          <h2
            class="mt-4 text-[34px] leading-[1.12] tracking-[-0.03em] text-[#111111] sm:text-[50px]"
            style="font-weight: 200"
          >
            Every Naira has a
            <span class="font-normal text-[#0369A1]">purpose</span>
            before you spend it.
          </h2>
          <p class="mt-4 text-[15px] leading-[1.7] text-[#667085]">
            PaySplit connects a dedicated Monnify salary account, Dojah identity verification,
            and a kobo-accurate double-entry ledger so your money routes itself automatically.
          </p>
        </div>

        <div class="mt-16 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div class="rounded-[24px] border border-black/[0.06] bg-[#F8FAFD] p-8">
            <p class="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#0369A1]">01 • Salary Account</p>
            <h3 class="mt-3 text-[21px] font-medium tracking-tight text-[#111111]">Dedicated Salary NUBAN</h3>
            <p class="mt-2.5 text-[14px] leading-[1.7] text-[#667085]">
              Receive your salary directly into your dedicated PaySplit account number. The
              moment funds settle, your active rules execute automatically.
            </p>
          </div>

          <div class="rounded-[24px] border border-black/[0.06] bg-[#F8FAFD] p-8">
            <p class="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#0369A1]">02 • Smart Rules</p>
            <h3 class="mt-3 text-[21px] font-medium tracking-tight text-[#111111]">Fixed &amp; Percentage Splits</h3>
            <p class="mt-2.5 text-[14px] leading-[1.7] text-[#667085]">
              Combine fixed amounts for rent or school fees with percentage splits for savings
              vaults and family beneficiaries, executed in your exact priority order.
            </p>
          </div>

          <div class="rounded-[24px] border border-black/[0.06] bg-[#F8FAFD] p-8">
            <p class="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#111111]">03 • Clarity</p>
            <h3 class="mt-3 text-[21px] font-medium tracking-tight text-[#111111]">Vaults, Receipts &amp; Audit</h3>
            <p class="mt-2.5 text-[14px] leading-[1.7] text-[#667085]">
              Track goal progress across unlimited savings vaults, verify 370+ Nigerian banks,
              and export PDF receipts or CSV statements whenever you need them.
            </p>
          </div>
        </div>

        <!-- Interactive Payday Split Simulator -->
        <div
          class="mt-12 rounded-[28px] border border-black/[0.06] p-7 sm:p-10"
          style="
            background:
              radial-gradient(50% 80% at 0% 100%, rgba(56, 169, 247, 0.14) 0%, rgba(255, 255, 255, 0) 70%),
              linear-gradient(180deg, #f8fafd 0%, #ffffff 100%);
          "
        >
          <div class="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div class="lg:col-span-5">
              <p class="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#33A7F5]">
                Interactive Preview
              </p>
              <h3
                class="mt-3 text-[30px] leading-[1.15] tracking-[-0.025em] text-[#111111] sm:text-[38px]"
                style="font-weight: 200"
              >
                See how your salary splits on payday.
              </h3>
              <p class="mt-3 text-[14px] leading-[1.7] text-[#667085]">
                Slide to your monthly income to preview how PaySplit routes fixed obligations,
                savings vaults, and family transfers automatically.
              </p>

              <div class="mt-7 rounded-2xl bg-[#0B0D10] px-5 py-4 text-white">
                <p class="text-[11px] uppercase tracking-[0.12em] text-white/60">Monthly Salary</p>
                <p class="mt-1 text-[28px] font-medium tabular-nums">{{ formatNaira(simulatedSalary) }}</p>
              </div>

              <div class="mt-5">
                <input
                  v-model.number="simulatedSalary"
                  type="range"
                  min="150000"
                  max="3000000"
                  step="50000"
                  aria-label="Simulated monthly salary"
                  class="h-2 w-full cursor-pointer rounded-full accent-[#0B0D10]"
                />
                <div class="mt-2 flex justify-between text-[11px] text-[#526071]">
                  <span>₦150,000</span>
                  <span>₦1,500,000</span>
                  <span>₦3,000,000</span>
                </div>
              </div>
            </div>

            <div class="space-y-3 lg:col-span-7">
              <div
                v-for="item in simulatorSplits"
                :key="item.label"
                class="rounded-2xl border border-black/[0.06] bg-white px-5 py-4 shadow-[0_6px_20px_rgba(15,23,42,0.03)]"
              >
                <div class="flex items-center justify-between gap-3">
                  <div>
                    <p class="text-[14px] font-semibold text-[#111111]">{{ item.label }}</p>
                    <p class="text-[12px] text-[#667085]">{{ item.rule }}</p>
                  </div>
                  <p class="text-[16px] font-semibold text-[#111111] tabular-nums">
                    {{ formatNaira(item.amount) }}
                  </p>
                </div>
                <div class="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#EEF2F6]">
                  <div
                    :class="['h-full rounded-full transition-all duration-200', item.barClass]"
                    :style="{ width: `${Math.min(100, item.pct)}%` }"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ================================================================
         SECTION 3: PRICING — 100% FREE FOREVER
         ================================================================ -->
    <section
      id="pricing"
      class="scroll-mt-8 py-24 sm:py-28"
      style="
        background:
          radial-gradient(45% 60% at 15% 85%, rgba(56, 169, 247, 0.14) 0%, rgba(255, 255, 255, 0) 70%),
          #f5f8fc;
      "
    >
      <div class="mx-auto max-w-[920px] px-6 sm:px-10">
        <div class="text-center">
          <p class="text-[13px] font-medium uppercase tracking-[0.14em] text-[#667085]">Pricing</p>
          <h2
            class="mt-4 text-[34px] leading-[1.12] tracking-[-0.03em] text-[#111111] sm:text-[52px]"
            style="font-weight: 200"
          >
            PaySplit is
            <span class="font-normal text-[#33A7F5]">100% Free</span>
            to use.
          </h2>
          <p class="mx-auto mt-4 max-w-[520px] text-[15px] leading-[1.7] text-[#667085]">
            No subscription tiers, no monthly maintenance charges, and no locked features.
            Every tool you need to automate payday is included from day one.
          </p>
        </div>

        <div class="mt-12 rounded-[28px] border border-black/[0.06] bg-white p-8 shadow-[0_20px_60px_rgba(15,23,42,0.06)] sm:p-11">
          <div class="flex flex-col items-start justify-between gap-6 border-b border-black/[0.06] pb-8 sm:flex-row sm:items-end">
            <div>
              <span class="inline-flex rounded-full bg-[#ECFDF3] px-3 py-1 text-[12px] font-semibold text-[#15803D]">
                Free to Use
              </span>
              <div class="mt-3 flex items-baseline gap-2">
                <span class="text-[54px] leading-none tracking-tight text-[#111111]" style="font-weight: 200">₦0</span>
                <span class="text-[15px] text-[#667085]">/ month</span>
              </div>
            </div>
            <RouterLink
              to="/app"
              class="inline-flex items-center gap-2 rounded-[10px] bg-[#0B0D10] px-7 py-3.5 text-[14px] font-medium text-white shadow-[0_12px_26px_rgba(11,13,16,0.2)] transition-all hover:-translate-y-0.5 hover:bg-[#1E232B]"
            >
              <span>Get Started Free</span>
              <ArrowRight class="h-4 w-4" />
            </RouterLink>
          </div>

          <ul class="mt-8 grid grid-cols-1 gap-4 text-[14px] text-[#344054] sm:grid-cols-2">
            <li class="flex items-center gap-3"><Check class="h-4 w-4 shrink-0 text-[#16A34A]" />Dedicated Monnify Salary NUBAN</li>
            <li class="flex items-center gap-3"><Check class="h-4 w-4 shrink-0 text-[#16A34A]" />Unlimited Savings Vaults &amp; Targets</li>
            <li class="flex items-center gap-3"><Check class="h-4 w-4 shrink-0 text-[#16A34A]" />Fixed &amp; Percentage Automatic Split Rules</li>
            <li class="flex items-center gap-3"><Check class="h-4 w-4 shrink-0 text-[#16A34A]" />Verified Bank Beneficiaries (370+ Banks)</li>
            <li class="flex items-center gap-3"><Check class="h-4 w-4 shrink-0 text-[#16A34A]" />Downloadable PDF Receipts &amp; CSV Statements</li>
            <li class="flex items-center gap-3"><Check class="h-4 w-4 shrink-0 text-[#16A34A]" />Real-Time Cash Flow &amp; Split Analytics</li>
          </ul>
        </div>
      </div>
    </section>

    <!-- ================================================================
         SECTION 4: BLOG
         ================================================================ -->
    <section id="blog" class="scroll-mt-8 bg-white py-24 sm:py-28">
      <div class="mx-auto max-w-[1160px] px-6 sm:px-10">
        <div class="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p class="text-[13px] font-medium uppercase tracking-[0.14em] text-[#667085]">Blog</p>
            <h2
              class="mt-3 text-[34px] leading-[1.12] tracking-[-0.03em] text-[#111111] sm:text-[46px]"
              style="font-weight: 200"
            >
              Playbooks for smarter paydays
            </h2>
          </div>
          <p class="max-w-[380px] text-[14px] text-[#667085]">
            Practical notes on salary automation, savings habits, and reliable money movement.
          </p>
        </div>

        <div class="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
          <article
            v-for="post in blogPosts"
            :key="post.id"
            class="group flex flex-col justify-between rounded-[24px] border border-black/[0.06] bg-[#F8FAFD] p-7 transition-all hover:-translate-y-1 hover:bg-white hover:shadow-[0_18px_40px_rgba(15,23,42,0.07)]"
          >
            <div>
              <div class="flex items-center justify-between text-[12px] text-[#667085]">
                <span class="rounded-full bg-white px-3 py-1 font-medium text-[#111111] border border-black/[0.05]">
                  {{ post.tag }}
                </span>
                <span>{{ post.readTime }}</span>
              </div>
              <h3 class="mt-5 text-[19px] font-medium leading-[1.35] text-[#111111]">
                {{ post.title }}
              </h3>
              <p class="mt-3 text-[14px] leading-[1.65] text-[#667085]">{{ post.excerpt }}</p>
            </div>
            <div class="mt-6 flex items-center justify-between border-t border-black/[0.05] pt-4">
              <span class="text-[12px] text-[#526071]">{{ post.date }}</span>
              <button
                type="button"
                class="inline-flex cursor-pointer items-center gap-1 text-[13px] font-semibold text-[#111111] transition-colors group-hover:text-[#33A7F5]"
                @click="activePost = post"
              >
                <span>Read article</span>
                <ArrowRight class="h-3.5 w-3.5" />
              </button>
            </div>
          </article>
        </div>
      </div>
    </section>

    <!-- ================================================================
         SECTION 5: CONTACT + FINAL CTA
         ================================================================ -->
    <section id="contact" class="scroll-mt-8 bg-[#F5F8FC] py-24 sm:py-28">
      <div class="mx-auto max-w-[1160px] px-6 sm:px-10">
        <div class="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div class="lg:col-span-5">
            <p class="text-[13px] font-medium uppercase tracking-[0.14em] text-[#667085]">Contact</p>
            <h2
              class="mt-3 text-[34px] leading-[1.12] tracking-[-0.03em] text-[#111111] sm:text-[44px]"
              style="font-weight: 200"
            >
              Questions? We reply fast.
            </h2>
            <p class="mt-3 text-[15px] leading-[1.7] text-[#667085]">
              Reach out with any question about dedicated salary accounts, split rules, or
              onboarding.
            </p>
            <div class="mt-8 space-y-4 text-[14px] text-[#344054]">
              <div class="flex items-start gap-3">
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-black/[0.06] bg-white text-[#111111]">
                  <MessageSquare class="h-4 w-4" />
                </span>
                <div>
                  <p class="font-medium text-[#111111]">Direct Enquiry Form</p>
                  <p class="text-[13px] text-[#667085]">
                    Drop your question using the form and we'll follow up at your email address.
                  </p>
                </div>
              </div>
              <div class="flex items-start gap-3">
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-black/[0.06] bg-white text-[#111111]">
                  <Clock class="h-4 w-4" />
                </span>
                <div>
                  <p class="font-medium text-[#111111]">Fast Response</p>
                  <p class="text-[13px] text-[#667085]">
                    Typical reply within 1 business day for onboarding, KYC, and split rule help.
                  </p>
                </div>
              </div>
              <RouterLink to="/app" class="flex items-start gap-3 group">
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-black/[0.06] bg-white text-[#111111] group-hover:border-[#33A7F5] group-hover:text-[#33A7F5] transition-colors">
                  <ShieldCheck class="h-4 w-4" />
                </span>
                <div>
                  <p class="font-medium text-[#111111] group-hover:text-[#33A7F5] transition-colors">
                    Self-Service Member Portal
                  </p>
                  <p class="text-[13px] text-[#667085]">
                    Sign in to manage verification, wallets, split rules, and transaction receipts.
                  </p>
                </div>
              </RouterLink>
            </div>
          </div>

          <div class="lg:col-span-7">
            <div class="rounded-[26px] border border-black/[0.06] bg-white p-7 shadow-[0_14px_40px_rgba(15,23,42,0.04)] sm:p-9">
              <div v-if="contactSubmitted" class="flex flex-col items-center py-10 text-center">
                <span class="flex h-14 w-14 items-center justify-center rounded-full bg-[#ECFDF3] text-[#16A34A]">
                  <CheckCircle2 class="h-7 w-7" />
                </span>
                <h3 class="mt-4 text-[20px] font-medium text-[#111111]">Message received</h3>
                <p class="mt-1.5 max-w-[360px] text-[14px] text-[#667085]">
                  Thanks for reaching out. We'll reply to <span class="font-medium text-[#111111]">{{ lastSubmittedEmail }}</span> as soon as possible.
                </p>
                <button
                  type="button"
                  class="mt-6 cursor-pointer rounded-[10px] border border-black/10 px-5 py-2.5 text-[13px] font-medium hover:bg-[#F8FAFD]"
                  @click="contactSubmitted = false"
                >
                  Send another message
                </button>
              </div>

              <form v-else class="space-y-4" @submit.prevent="submitContact">
                <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label class="block">
                    <span class="mb-1.5 block text-[13px] font-medium text-[#344054]">Full Name</span>
                    <input
                      v-model="contactName"
                      type="text"
                      required
                      placeholder="Amaka Okafor"
                      class="w-full rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFD] px-4 py-3 text-[14px] focus:border-[#111111] focus:bg-white focus:outline-none"
                    />
                  </label>
                  <label class="block">
                    <span class="mb-1.5 block text-[13px] font-medium text-[#344054]">Email Address</span>
                    <input
                      v-model="contactEmail"
                      type="email"
                      required
                      placeholder="amaka@example.com"
                      class="w-full rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFD] px-4 py-3 text-[14px] focus:border-[#111111] focus:bg-white focus:outline-none"
                    />
                  </label>
                </div>
                <label class="block">
                  <span class="mb-1.5 block text-[13px] font-medium text-[#344054]">Message</span>
                  <textarea
                    v-model="contactMessage"
                    rows="4"
                    required
                    placeholder="How can we help?"
                    class="w-full rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFD] px-4 py-3 text-[14px] focus:border-[#111111] focus:bg-white focus:outline-none"
                  />
                </label>
                <p
                  v-if="contactError"
                  class="rounded-[12px] border border-rose-200 bg-rose-50 px-4 py-2.5 text-[13px] text-rose-700"
                >
                  {{ contactError }}
                </p>
                <button
                  type="submit"
                  :disabled="contactSending"
                  class="inline-flex cursor-pointer items-center gap-2 rounded-[10px] bg-[#0B0D10] px-6 py-3 text-[14px] font-medium text-white transition-colors hover:bg-[#1E232B] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Loader2 v-if="contactSending" class="h-4 w-4 animate-spin" />
                  <span>{{ contactSending ? "Sending..." : "Send Message" }}</span>
                  <ArrowRight v-if="!contactSending" class="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        </div>

        <!-- Final CTA -->
        <div
          class="mt-20 overflow-hidden rounded-[28px] px-7 py-14 text-center text-white shadow-[0_24px_60px_rgba(11,13,16,0.2)] sm:px-14 sm:py-16"
          style="
            background:
              radial-gradient(50% 90% at 15% 100%, rgba(56, 169, 247, 0.35) 0%, rgba(11, 13, 16, 0) 70%),
              radial-gradient(45% 80% at 88% 0%, rgba(56, 169, 247, 0.2) 0%, rgba(11, 13, 16, 0) 65%),
              #0b0d10;
          "
        >
          <h2
            class="mx-auto max-w-[680px] text-[32px] leading-[1.12] tracking-[-0.03em] sm:text-[48px]"
            style="font-weight: 200"
          >
            Put your next payday on
            <span class="font-normal text-[#33A7F5]">autopilot.</span>
          </h2>
          <p class="mx-auto mt-4 max-w-[480px] text-[15px] text-white/70">
            Launch the PaySplit app to claim your free salary account and set up your first
            split rules.
          </p>
          <div class="mt-8 flex justify-center">
            <RouterLink
              to="/app"
              class="inline-flex items-center gap-2 rounded-[10px] bg-white px-7 py-3.5 text-[14px] font-semibold text-[#111111] shadow-lg transition-all hover:-translate-y-0.5 hover:bg-[#F5F8FC]"
            >
              <span>Get Started</span>
              <ArrowRight class="h-4 w-4" />
            </RouterLink>
          </div>
        </div>
      </div>
    </section>
    </main>

    <footer class="border-t border-black/[0.06] bg-white py-10">
      <div class="mx-auto flex max-w-[1160px] flex-col items-center justify-between gap-6 px-6 sm:flex-row sm:px-10">
        <div class="flex items-center gap-3">
          <BrandLogo show-wordmark size="sm" />
          <span class="text-[12px] text-[#526071]">© {{ currentYear }} PaySplit</span>
        </div>
        <div class="flex flex-wrap items-center justify-center gap-6 text-[13px] text-[#667085]">
          <a
            v-for="link in navLinks"
            :key="link.href"
            :href="link.href"
            class="hover:text-[#111111]"
            @click.prevent="scrollToSection(link.href)"
          >
            {{ link.label }}
          </a>
        </div>
      </div>
    </footer>

    <!-- Blog Reader Modal -->
    <div
      v-if="activePost"
      class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/45 p-4 backdrop-blur-sm"
      @click.self="activePost = null"
    >
      <div class="flex max-h-[85dvh] w-full max-w-[640px] flex-col overflow-hidden rounded-[24px] bg-white shadow-2xl">
        <div class="flex shrink-0 items-center justify-between gap-4 border-b border-black/5 px-6 py-4 sm:px-8">
          <span class="rounded-full bg-[#EBF6FE] px-3 py-1 text-[12px] font-semibold text-[#1465A3]">
            {{ activePost.tag }} • {{ activePost.readTime }}
          </span>
          <button
            type="button"
            aria-label="Close article"
            class="cursor-pointer rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
            @click="activePost = null"
          >
            <X class="h-5 w-5" />
          </button>
        </div>
        <div class="flex-1 overflow-y-auto px-6 py-5 sm:px-8">
          <h3 class="text-[22px] font-medium leading-[1.3] text-[#111111] sm:text-[24px]">{{ activePost.title }}</h3>
          <p class="mt-1.5 text-[12px] text-[#526071]">{{ activePost.date }}</p>
          <div class="mt-5 space-y-4 text-[15px] leading-[1.75] text-[#475467]">
            <p v-for="(paragraph, i) in activePost.body" :key="i">{{ paragraph }}</p>
          </div>
        </div>
        <div class="flex shrink-0 items-center justify-between border-t border-black/5 px-6 py-4 sm:px-8">
          <button
            type="button"
            class="cursor-pointer text-[13px] font-medium text-[#667085] hover:text-[#111111]"
            @click="activePost = null"
          >
            Close
          </button>
          <RouterLink
            to="/app"
            class="inline-flex items-center gap-1.5 rounded-[10px] bg-[#0B0D10] px-5 py-2.5 text-[13px] font-medium text-white hover:bg-[#1E232B]"
          >
            <span>Get Started</span>
            <ArrowRight class="h-3.5 w-3.5" />
          </RouterLink>
        </div>
      </div>
    </div>
  </div>
</template>
