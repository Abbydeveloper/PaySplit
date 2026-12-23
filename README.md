# PaySplit

PaySplit is an automated salary-routing fintech application that receives a user's salary into a dedicated collection account and automatically splits it across savings wallets and external bank beneficiaries using deterministic priority rules and a double-entry ledger.

---

## Live Links & Reviewer Credentials

| Surface | URL |
|---|---|
| **Backend API (Render)** | https://paysplitapp.onrender.com |
| **API Health Check** | https://paysplitapp.onrender.com/api/v1/health |
| **OpenAPI / Swagger Docs** | https://paysplitapp.onrender.com/api/docs |
| **Frontend Web (Vercel)** | https://paysplitapp-nine.vercel.app |
| **Demo Video (End-to-End)** | [Paysplit Demo](https://www.youtube.com/watch?v=5kGiaXam5UA) |
| **Admin Portal Demo Video** | [Paysplit Admin Demo](https://www.youtube.com/watch?v=oIzAlu26zTU) |

**Key Frontend Routes:**
- `/` — Marketing landing page
- `/app` — Customer application entry (`/login`, `/register`, `/dashboard`, `/destinations`, `/splits`, `/transactions`, `/analytics`, `/notifications`, `/settings`)
- `/admin/login` & `/admin` — Dedicated Admin Portal (Overview, Manage Users, Full Ledger, Settings)

**Seeded Admin Credentials (`pnpm db:seed`):**
- **Email:** `admin@paysplit.local`
- **Password:** `AdminPass123!`

---

## Architecture Overview

PaySplit is structured as a pnpm TypeScript monorepo:

```text
PaySplit/
├── apps/
│   ├── api/          # Express 5 + TypeScript + Prisma + PostgreSQL REST API
│   └── web/          # Vue 3 + Vite + TypeScript + Tailwind CSS v4 SPA
├── packages/
│   └── shared/       # Shared domain enums, types, and minor-unit formatters
├── docs/
│   ├── DESIGN_DECISIONS.md  # Engineering, ledger, security & UX design decisions
│   └── TOOL_CHOICES.md      # Tool, sandbox, and architecture writeup
├── vercel.json       # Root Vercel deployment configuration for apps/web
└── render.yaml       # One-click Render deployment blueprint for apps/api
```

### Core Engineering Guarantees

1. **Double-Entry Ledger (`apps/api/src/modules/ledger/`):**
   - Every monetary movement is posted as an immutable `LedgerTransaction` with balanced `LedgerEntry` rows (`sum(DEBIT) === sum(CREDIT)`).
   - Account balances are always derived from immutable ledger entries — never stored as mutable balance columns.
   - All money is represented in integer minor units (`BigInt` kobo for NGN) to eliminate floating-point drift.
   - Failed external payouts are reversed via an immutable inverse `REVERSAL` transaction rather than mutating history.
2. **Deterministic Split Engine (`apps/api/src/modules/splits/`):**
   - Maximum one split rule per wallet or beneficiary, ordered by `priority ASC, createdAt ASC`.
   - Percentage allocations are always calculated from the **original confirmed salary amount** (integer floor in minor units).
   - Rules exceeding remaining funds are **skipped** (`SKIPPED_INSUFFICIENT_FUNDS`), never partially fulfilled; lower-priority rules that fit still execute, and any unallocated remainder stays in the dedicated salary account.
   - Automatic pay-in splits and manual "Run Now" splits are guarded by unique idempotency keys and a PostgreSQL advisory-locked reconciliation scheduler.
3. **Provider-Agnostic Ports (`apps/api/src/ports/`):**
   - `VerificationProvider` (Dojah Nigeria BVN/NIN + liveness adapter + international region router)
   - `PaymentProvider` (Monnify sandbox adapter for reserved virtual accounts, bank lookup, transfers, and HMAC-SHA512 webhooks)
   - `EmailProvider` (Console, Brevo, and Resend adapters)
4. **Security & Access Control:**
   - JWT access tokens + rotating HttpOnly refresh cookies, bcrypt password hashing, email verification, and password reset.
   - Sensitive KYC identifiers (BVN/NIN) are encrypted at rest with AES-256-GCM and returned only in masked form.
   - Backend middleware independently enforces `requireAuth`, `requireEmailVerified`, `requireKycApproved`, and `requireAdmin`.

---

## Local Setup

### Prerequisites

- **Node.js** 20+ (tested on Node 22/26)
- **pnpm** 9+ (`npm install -g pnpm`)
- **PostgreSQL** database (e.g., free [Neon](https://neon.tech) project or local Postgres)

### 1. Install Dependencies

```bash
pnpm install
```

### 2. Configure Environment Variables

Copy `.env.example` into `apps/api/.env` (and optionally `apps/web/.env`):

```bash
cp .env.example apps/api/.env
```

Key variables in `apps/api/.env`:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string (Neon or local) |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | 32+ char random secrets for auth tokens |
| `PII_ENCRYPTION_KEY` | 64-character hex key (32 bytes) for AES-256-GCM PII encryption |
| `MONNIFY_API_KEY`, `MONNIFY_SECRET_KEY`, `MONNIFY_CONTRACT_CODE`, `MONNIFY_SOURCE_ACCOUNT_NUMBER` | Monnify sandbox credentials for virtual accounts & transfers |
| `DOJAH_APP_ID`, `DOJAH_PRIVATE_KEY`, `DOJAH_WEBHOOK_SECRET` | Dojah sandbox credentials for Nigerian BVN/NIN + liveness |
| `EMAIL_PROVIDER` (`console`, `brevo`, `resend`) | Email adapter (`console` prints verification/reset links to API logs) |

In `apps/web/.env`:

```env
VITE_API_URL=http://localhost:4000/api/v1
```

### 3. Run Database Migrations & Seed Admin

```bash
pnpm db:generate
pnpm db:migrate
pnpm db:seed
```

The seed script creates a default admin account (`admin@paysplit.local` / `AdminPass123!`, configurable via `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`).

### 4. Start Development Servers

```bash
pnpm dev
```

- **Web App:** http://localhost:5173
- **API:** http://localhost:4000
- **OpenAPI / Swagger UI:** http://localhost:4000/api/docs

---

## Testing & Verification

```bash
pnpm typecheck
pnpm build
pnpm test
```

Unit tests cover:
- Double-entry ledger balance & conservation invariants (`ledger.service.test.ts`)
- Deterministic split calculator: assessment 600k scenario, skip-not-partial, floor rounding, priority tie-breaking (`split-calculator.test.ts`)
- Monnify kobo conversion, status normalization, HMAC-SHA512 webhook verification & parsing (`monnify.payment.test.ts`)
- Dojah regional KYC routing, status normalization & HMAC-SHA256 webhook verification (`dojah.kyc.test.ts`)
- Auth/KYC Zod validation schemas, AES-256-GCM + bcrypt crypto utilities, and RBAC/KYC guards

---

## Deployment (Free Tier)

- **Database:** [Neon](https://neon.tech) PostgreSQL — run `pnpm --filter @paysplit/api exec prisma migrate deploy` and `pnpm db:seed`.
- **Backend API:** [Render](https://render.com) — import this repo using `render.yaml` and populate the secret env vars (`DATABASE_URL`, `JWT_*`, `PII_ENCRYPTION_KEY`, `MONNIFY_*`, `DOJAH_*`, `APP_URL`).
- **Frontend Web:** [Vercel](https://vercel.com) — set Root Directory to `apps/web`, Build Command to `pnpm --filter @paysplit/shared build && pnpm --filter @paysplit/web build`, Output Directory to `dist`, and `VITE_API_URL` to your Render API URL (`https://<service>.onrender.com/api/v1`). SPA routing is pre-configured in `apps/web/vercel.json`.

---

## Documentation

- [docs/DESIGN_DECISIONS.md](./docs/DESIGN_DECISIONS.md) — Architecture, double-entry ledger, split engine, security/RBAC, and UX design decisions.
- [docs/TOOL_CHOICES.md](./docs/TOOL_CHOICES.md) — Full breakdown of languages, frameworks, payment/KYC/email sandboxes, and hosting platforms chosen and why.
