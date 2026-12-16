export const openApiSpec = {
  openapi: "3.1.0",
  info: {
    title: "PaySplit API",
    version: "1.0.0",
    description:
      "Automated salary-splitting API with double-entry ledger, regional KYC, and dedicated virtual collection accounts.",
  },
  servers: [
    {
      url: "/api/v1",
      description: "PaySplit API v1",
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
  },
  paths: {
    "/health": {
      get: {
        tags: ["System"],
        summary: "Health check",
        responses: {
          "200": { description: "Service is healthy" },
          "503": { description: "Database unavailable" },
        },
      },
    },
    "/auth/register": {
      post: {
        tags: ["Auth"],
        summary: "Register a new customer account and send verification email",
        responses: {
          "201": { description: "Account created with access token and refresh cookie" },
          "400": { description: "Validation error" },
          "409": { description: "Email already registered" },
        },
      },
    },
    "/auth/verify-email": {
      post: {
        tags: ["Auth"],
        summary: "Verify email address using a single-use token",
        responses: {
          "200": { description: "Email verified" },
          "400": { description: "Invalid or expired token" },
        },
      },
    },
    "/auth/resend-verification": {
      post: {
        tags: ["Auth"],
        summary: "Resend email verification message",
        responses: {
          "200": { description: "Accepted" },
        },
      },
    },
    "/auth/login": {
      post: {
        tags: ["Auth"],
        summary: "Sign in with email and password",
        responses: {
          "200": { description: "Authenticated with access token and refresh cookie" },
          "401": { description: "Invalid credentials" },
        },
      },
    },
    "/auth/refresh": {
      post: {
        tags: ["Auth"],
        summary: "Rotate HttpOnly refresh session and issue a new access token",
        responses: {
          "200": { description: "Session refreshed" },
          "401": { description: "Invalid or expired refresh session" },
        },
      },
    },
    "/auth/logout": {
      post: {
        tags: ["Auth"],
        summary: "Revoke current refresh session and clear cookie",
        responses: {
          "204": { description: "Logged out" },
        },
      },
    },
    "/auth/forgot-password": {
      post: {
        tags: ["Auth"],
        summary: "Request a password reset email",
        responses: {
          "200": { description: "Accepted" },
        },
      },
    },
    "/auth/reset-password": {
      post: {
        tags: ["Auth"],
        summary: "Reset password using a single-use reset token",
        responses: {
          "200": { description: "Password reset completed" },
          "400": { description: "Invalid or expired token" },
        },
      },
    },
    "/auth/me": {
      get: {
        tags: ["Auth"],
        summary: "Get the currently authenticated user profile",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "Authenticated user" },
          "401": { description: "Unauthorized" },
        },
      },
    },
    "/auth/profile": {
      patch: {
        tags: ["Auth"],
        summary: "Update profile (country, phone number, name, expected salary day)",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "Profile updated" },
          "403": { description: "Email not verified" },
        },
      },
    },
    "/kyc/status": {
      get: {
        tags: ["KYC"],
        summary: "Get current user KYC status and masked latest verification record",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "Verification status and next step guidance" },
        },
      },
    },
    "/kyc/identity": {
      post: {
        tags: ["KYC"],
        summary: "Submit regional identity document (Nigeria BVN/NIN or international ID)",
        security: [{ bearerAuth: [] }],
        responses: {
          "201": { description: "Identity submitted; advances to liveness check" },
          "400": { description: "Validation or unsupported jurisdiction error" },
        },
      },
    },
    "/kyc/liveness": {
      post: {
        tags: ["KYC"],
        summary: "Submit selfie image for liveness verification",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "Liveness result and updated KYC status" },
        },
      },
    },
    "/kyc/webhooks/{provider}": {
      post: {
        tags: ["KYC"],
        summary: "Receive HMAC-signed KYC status webhook from verification provider",
        responses: {
          "200": { description: "Webhook processed idempotently" },
          "401": { description: "Invalid webhook signature" },
        },
      },
    },
    "/salary-account": {
      get: {
        tags: ["Salary Account"],
        summary: "Get dedicated salary collection account and live ledger balance",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Salary account details or null" } },
      },
    },
    "/salary-account/provision": {
      post: {
        tags: ["Salary Account"],
        summary: "Provision dedicated virtual salary account (requires KYC approval)",
        security: [{ bearerAuth: [] }],
        responses: {
          "201": { description: "Dedicated salary account provisioned" },
          "403": { description: "KYC approval required" },
        },
      },
    },
    "/wallets": {
      get: {
        tags: ["Wallets"],
        summary: "List user wallets with live ledger-derived balances",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Wallets and balance totals" } },
      },
      post: {
        tags: ["Wallets"],
        summary: "Create a new savings wallet",
        security: [{ bearerAuth: [] }],
        responses: { "201": { description: "Wallet created" } },
      },
    },
    "/wallets/{id}/move-to-salary": {
      post: {
        tags: ["Wallets"],
        summary: "Move funds from a savings wallet back to the dedicated salary account",
        security: [{ bearerAuth: [] }],
        responses: { "201": { description: "Internal ledger move completed" } },
      },
    },
    "/beneficiaries": {
      get: {
        tags: ["Beneficiaries"],
        summary: "List user beneficiaries with masked account numbers",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Beneficiaries list" } },
      },
      post: {
        tags: ["Beneficiaries"],
        summary: "Add a bank beneficiary",
        security: [{ bearerAuth: [] }],
        responses: { "201": { description: "Beneficiary created" } },
      },
    },
    "/beneficiaries/banks": {
      get: {
        tags: ["Beneficiaries"],
        summary: "List supported Nigerian banks from the active payment provider",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Bank directory" } },
      },
    },
    "/beneficiaries/resolve": {
      post: {
        tags: ["Beneficiaries"],
        summary: "Verify a bank account number and return account holder name",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Resolved account name" } },
      },
    },
    "/splits/rules": {
      get: {
        tags: ["Splits"],
        summary: "List split rules ordered by priority",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Split rules list" } },
      },
      post: {
        tags: ["Splits"],
        summary: "Create a fixed or percentage split rule (max 1 per destination)",
        security: [{ bearerAuth: [] }],
        responses: { "201": { description: "Split rule created" } },
      },
    },
    "/splits/preview": {
      post: {
        tags: ["Splits"],
        summary: "Dry-run deterministic split calculation for a hypothetical salary amount",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Computed split plan" } },
      },
    },
    "/splits/run": {
      post: {
        tags: ["Splits"],
        summary: "Manually trigger an idempotent salary split (requires KYC approval)",
        security: [{ bearerAuth: [] }],
        responses: { "201": { description: "Split execution summary" } },
      },
    },
    "/splits/executions": {
      get: {
        tags: ["Splits"],
        summary: "List past split executions and per-destination item statuses",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Split executions history" } },
      },
    },
    "/splits/items/{id}/retry": {
      post: {
        tags: ["Splits"],
        summary: "Safely retry a failed beneficiary payout item",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Retry initiated" } },
      },
    },
    "/payments/webhooks/{provider}": {
      post: {
        tags: ["Payments"],
        summary: "Receive HMAC-SHA512 signed pay-in and disbursement webhooks",
        responses: { "200": { description: "Webhook processed idempotently" } },
      },
    },
    "/transactions": {
      get: {
        tags: ["Transactions"],
        summary: "List filterable user ledger transactions",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Paginated transactions" } },
      },
    },
    "/transactions/{id}": {
      get: {
        tags: ["Transactions"],
        summary: "Get transaction details including double-entry ledger legs",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Transaction detail" } },
      },
    },
    "/transactions/{id}/receipt.pdf": {
      get: {
        tags: ["Transactions"],
        summary: "Download PDF transaction receipt",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "PDF receipt binary" } },
      },
    },
    "/transactions/statement.csv": {
      get: {
        tags: ["Transactions"],
        summary: "Download CSV account statement",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "CSV file" } },
      },
    },
    "/transactions/statement.pdf": {
      get: {
        tags: ["Transactions"],
        summary: "Download PDF account statement",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "PDF statement binary" } },
      },
    },
    "/notifications": {
      get: {
        tags: ["Notifications"],
        summary: "List in-app notifications and unread count",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Notifications list" } },
      },
    },
    "/admin/overview": {
      get: {
        tags: ["Admin"],
        summary: "Get platform metrics (Admin role required)",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Admin KPIs" } },
      },
    },
    "/admin/users": {
      get: {
        tags: ["Admin"],
        summary: "Inspect platform users, KYC status, and salary accounts",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Users list" } },
      },
    },
    "/admin/transactions": {
      get: {
        tags: ["Admin"],
        summary: "Inspect platform-wide ledger transactions",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Platform transactions" } },
      },
    },
    "/admin/test-payin": {
      post: {
        tags: ["Admin"],
        summary: "Initiate sandbox test salary pay-in for a user",
        security: [{ bearerAuth: [] }],
        responses: { "201": { description: "Test deposit credited and optional auto-split run" } },
      },
    },
  },
} as const;
