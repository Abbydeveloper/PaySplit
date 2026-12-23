# PaySplit — Design Decisions

This document summarizes the key engineering, security, financial, and UX design decisions made while building PaySplit.

---

## 1. Immutable Double-Entry Ledger & Integer Minor Units

- **Derived balances, never mutable balance columns:** Every salary deposit, wallet allocation, wallet-to-salary move, external beneficiary transfer, and reversal creates an immutable `LedgerTransaction` with balanced `LedgerEntry` rows (`sum(DEBIT) === sum(CREDIT)`). Account balances are computed from ledger entries so historical state can always be audited and reconciled.
- **Integer minor units (`BigInt` kobo):** All NGN amounts are stored in kobo as `BigInt` in PostgreSQL/Prisma and serialized as strings over JSON to eliminate IEEE-754 floating-point drift.
- **Immutable reversals:** Failed external payouts are reversed via an explicit inverse `REVERSAL` transaction rather than mutating or deleting prior entries.

---

## 2. Deterministic Split Execution Engine

- **Priority ordering & single rule per destination:** Each wallet or beneficiary can have at most one split rule. Rules execute deterministically ordered by `priority ASC, createdAt ASC`.
- **Percentage basis:** Percentage rules always compute against the **original confirmed salary deposit** (integer floor in minor units), never the dwindling remainder.
- **Skip-not-partial semantics:** If a rule's required amount exceeds remaining funds, that rule is recorded as `SKIPPED_INSUFFICIENT_FUNDS` rather than partially fulfilled; lower-priority rules that still fit execute normally, and any unallocated remainder stays in the dedicated salary account.
- **Idempotency & background reconciliation:** Automatic pay-in splits, webhook ingestion, and manual "Run Now" triggers use unique idempotency keys (`SplitExecution.idempotencyKey`, `WebhookEvent.eventId`). A PostgreSQL advisory-locked scheduler (`pg_try_advisory_lock`) reconciles confirmed unsplit deposits and pending payouts safely across restarts/replicas without requiring Redis.

---

## 3. Provider-Agnostic Ports & Adapters

All external dependencies sit behind TypeScript port interfaces in `apps/api/src/ports/`:

- **`PaymentProvider` (`monnify.payment.ts`):** Handles reserved virtual accounts, bank directory lookup, account name resolution, transfers, transfer status polling, and HMAC-SHA512 webhook signature verification using preserved raw request bodies (`req.rawBody`).
- **`VerificationProvider` (`dojah.kyc.ts` + `region-router.ts`):** Routes Nigerian users (`NG`) to Dojah BVN/NIN + selfie liveness verification while preserving an extensible international adapter path.
- **`EmailProvider` (`brevo.email.ts`, `resend.email.ts`, `console.email.ts`):** Swappable transactional email adapters for verification, password reset, KYC outcome, and salary split notifications.

---

## 4. Authentication, RBAC & Session Isolation

- **Access + rotating refresh tokens:** Short-lived JWT access tokens are paired with rotating `HttpOnly` refresh cookies (`COOKIE_SECURE=true` in production) and bcrypt password hashing.
- **Strict Customer vs. Admin portal separation:**
  - Customer sign-in (`POST /api/v1/auth/login`) rejects `ADMIN` accounts, and Admin sign-in (`POST /api/v1/auth/admin/login`) rejects non-`ADMIN` accounts.
  - Both return a standard non-enumerating error (`"Invalid email or password."`) without revealing account existence or role, while audit-logging denied attempts (`ADMIN_LOGIN_DENIED`, `CUSTOMER_LOGIN_DENIED_ADMIN`).
  - Frontend router guards and backend middleware (`requireAuth`, `requireEmailVerified`, `requireKycApproved`, `requireAdmin`) enforce strict role separation so logged-in admins always land on `/admin` and customers cannot access admin routes or data.
- **PII protection:** Sensitive identifiers (BVN/NIN) are encrypted at rest with AES-256-GCM (`PII_ENCRYPTION_KEY`), masked in API responses, and redacted from Pino structured logs.

---

## 5. Unified Monorepo vs. Separate Production Deployments

- **Current layout:** Marketing (`/`), Customer App (`/app`, `/dashboard`, `/destinations`, `/splits`, `/transactions`, `/analytics`, `/notifications`, `/settings`), and Admin Portal (`/admin/login`, `/admin`) live in one Vue 3 SPA inside this monorepo for streamlined evaluation and deployment.
- **Future extraction path:** All three surfaces are cleanly isolated by route groups, shells (`AppShell` vs. dedicated Admin shell), and backend RBAC middleware so they can be split into independent subdomains/deployments with minimal refactoring.

---

## 6. Frontend UX & State Persistence Decisions

- **URL query persistence:** Active tabs and selections in Admin (`?tab=...&user=...&sub=...`) and Destinations (`?tab=beneficiaries` / `?wallet=<id>`) persist in URL query parameters so page reloads preserve exact navigation state.
- **Slideable 3-per-row wallet carousels:** Wallet cards render in a snap-scrolling single row (3 per view on desktop, 2 on tablet, 1 on mobile) with left/right controls so adding wallets never pushes activity tables down the page.
- **Focused notification UX:** The Dashboard hero slider only appears when unread notifications exist (while preserving constant hero height); the Bell notification tray shows recent unread notifications with a blurred backdrop and a direct link to full `/notifications` history; Admin alerts support direct inline actions (review user, approve KYC, retry failed payout, inspect ledger/receipt).
