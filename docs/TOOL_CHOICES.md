# PaySplit — Tool-Choice & Architecture Writeup

This document explains the tools, languages, frameworks, sandboxes, and hosting platforms chosen to build PaySplit, along with the trade-offs considered for each decision.

---

## 1. Monorepo & Language

- **TypeScript (strict mode) + pnpm Workspaces (`apps/api`, `apps/web`, `packages/shared`)**
  - **Why:** Sharing domain enums (`KycStatus`, `AllocationMethod`, `TransactionType`, `WalletCategory`, `BeneficiaryCategory`) and minor-unit formatting helpers (`formatMinorUnits`) across backend and frontend prevents contract drift between the API and UI.
  - **Why pnpm:** Fast, deterministic lockfile, strict dependency isolation, and native workspace filtering without the overhead of Turborepo/Nx for a 3-package repo.

---

## 2. Backend Framework & Database

- **Express 5 + TypeScript + Zod + Swagger UI (OpenAPI 3.1)**
  - **Why Express over Sails.js:** Express provides explicit control over middleware ordering (critical for preserving `req.rawBody` for HMAC webhook signature verification), clean modular routing, and first-class TypeScript support. Sails' Waterline ORM lacks strong TypeScript typing and makes strict PostgreSQL ACID transactions and advisory locks cumbersome.
  - **Why Zod:** Single-source runtime validation and TypeScript inference for all request payloads, query filters, and environment variables.
  - **Why Pino:** Structured JSON logging with built-in field redaction so passwords, bearer tokens, BVN/NIN numbers, and provider keys never leak into logs.

- **PostgreSQL (Neon) + Prisma ORM**
  - **Why PostgreSQL:** A double-entry financial ledger requires ACID transactions, unique constraints for idempotency keys (`SplitExecution.idempotencyKey`, `WebhookEvent.eventId`, `LedgerTransaction.reference`), and PostgreSQL advisory locks (`pg_try_advisory_lock`) for safe multi-instance scheduling.
  - **Why Integer Minor Units (`BigInt` kobo) + Derived Balances:** Avoiding floating-point arithmetic eliminates rounding bugs; deriving balances from immutable `LedgerEntry` rows ensures balances can always be audited and reconciled.
  - **Why Prisma:** Type-safe schema migrations, `BigInt` support, clean `$transaction` composition, and zero boilerplate for relational queries.

---

## 3. Frontend Framework

- **Vue 3 (Composition API, TypeScript) + Vite + Vue Router + Pinia + TanStack Vue Query + Tailwind CSS v4 + Lucide Icons**
  - **Why Vue 3 + Vite:** Fast local iteration, crisp single-file components, and small production bundles.
  - **Why Pinia + TanStack Vue Query:** Pinia cleanly manages authentication/session bootstrap and silent `/auth/refresh` token rotation, while TanStack Vue Query handles server state caching, loading/error states, and automatic invalidation after mutations (wallet moves, split runs, KYC updates).
  - **Why Tailwind CSS v4:** Rapid parity with the PaySplit Figma design system (dark navy `#071B34`/`#0B1220` headers, high-contrast cards, responsive grids, accessible focus states).

---

## 4. Provider Sandboxes (Free Tier, Behind Swappable Ports)

All external integrations sit behind explicit TypeScript interfaces in `apps/api/src/ports/` so core domain services never couple to a vendor SDK.

- **Payments — Monnify Sandbox (`PaymentProvider`)**
  - **Why Monnify over Paystack:** Paystack test accounts typically restrict Dedicated Virtual Account (Dedicated NUBAN) creation without live business approval. Monnify's free sandbox supports Dedicated Reserved Accounts (`getAllAvailableBanks: true`), Nigerian bank directory lookup, account name validation, single transfers, transfer status polling, and HMAC-SHA512 webhooks out of the box.
- **KYC & Liveness — Dojah Sandbox (`VerificationProvider` + Region Router)**
  - **Why Dojah:** Free sandbox with Nigerian BVN/NIN verification, selfie liveness check, and HMAC-SHA256 webhooks. A country-based router (`NG` → `DojahKycAdapter`, international → `InternationalKycAdapter`) makes adding Stripe Identity or Persona for non-Nigerian users a single adapter swap.
- **Transactional Email — Brevo / Resend / Console (`EmailProvider`)**
  - **Why swappable:** `console` works zero-config in local development; Brevo's free tier sends to any recipient without requiring a custom domain, while Resend is supported when a verified domain is available.

---

## 5. PDF Receipts, CSV Statements & Background Scheduling

- **`pdfkit` + custom RFC-4180 CSV serializer**
  - **Why `pdfkit` over Puppeteer/Playwright:** Generates PDF receipts and account statements directly in Node.js with minimal memory and no headless Chromium binary — essential for staying within free-tier container limits on Render.
- **PostgreSQL Advisory-Locked Scheduler (`split-scheduler.ts`)**
  - **Why:** Reconciles confirmed unsplit deposits and pending disbursements safely across restarts/replicas without requiring a paid Redis or worker add-on.

---

## 6. Hosting & Deployment (Free Tier)

- **Vercel (Frontend):** Zero-config Vite SPA hosting with automatic GitHub deploys and clean SPA rewrites (`apps/web/vercel.json`).
- **Render (Backend API):** Free Node.js web service with blueprint support (`render.yaml`) and automatic HTTPS for Monnify/Dojah webhook callbacks.
- **Neon (PostgreSQL):** Free serverless PostgreSQL with branching and SSL out of the box.
