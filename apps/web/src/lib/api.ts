export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;
  readonly requestId?: string;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: unknown,
    requestId?: string
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

const SAFE_ERROR_MESSAGES: Record<string, string> = {
  NETWORK_ERROR: "Unable to reach PaySplit right now. Check your connection and try again.",
  INTERNAL_SERVER_ERROR: "Something went wrong on our end. Please try again shortly.",
  PAYMENT_SERVICE_UNAVAILABLE: "Payment service is temporarily unavailable. Please try again shortly.",
  PAYMENT_PROVIDER_ERROR: "Payment service is temporarily unavailable. Please try again shortly.",
  PAYMENT_PROVIDER_NOT_CONFIGURED: "Payment service is temporarily unavailable. Please try again shortly.",
  PAYMENT_PROVIDER_AUTH_ERROR: "Payment service is temporarily unavailable. Please try again shortly.",
  KYC_SERVICE_UNAVAILABLE: "Identity verification service is temporarily unavailable. Please try again shortly.",
  KYC_PROVIDER_ERROR: "Identity verification service is temporarily unavailable. Please try again shortly.",
  KYC_PROVIDER_NOT_CONFIGURED: "Identity verification service is temporarily unavailable. Please try again shortly.",
  KYC_LIVENESS_ERROR: "Identity verification service is temporarily unavailable. Please try again shortly.",
  BANK_ACCOUNT_INVALID: "We couldn't verify that bank account. Please check the bank and 10-digit account number.",
  TOO_MANY_REQUESTS: "Too many attempts. Please wait a moment and try again.",
};

export function sanitizeApiErrorMessage(
  status: number,
  code: string,
  serverMessage?: string
): string {
  if (code in SAFE_ERROR_MESSAGES) {
    return SAFE_ERROR_MESSAGES[code]!;
  }
  if (status === 429) {
    return SAFE_ERROR_MESSAGES.TOO_MANY_REQUESTS!;
  }
  if (status >= 500 || status === 0) {
    return SAFE_ERROR_MESSAGES.INTERNAL_SERVER_ERROR!;
  }
  const msg = (serverMessage ?? "").trim();
  if (!msg || /\/api\/v\d|prisma|sql|stack|deprecated|monnify|dojah/i.test(msg)) {
    return "Unable to complete your request. Please check your input and try again.";
  }
  return msg;
}

let accessTokenGetter: () => string | null = () => null;
let tokenRefresher: (() => Promise<string | null>) | null = null;

export function configureApiAuth(
  getToken: () => string | null,
  refreshToken: () => Promise<string | null>
): void {
  accessTokenGetter = getToken;
  tokenRefresher = refreshToken;
}

export function getApiBaseUrl(): string {
  return (
    import.meta.env.VITE_API_URL ??
    import.meta.env.VITE_API_BASE_URL ??
    "http://localhost:4000/api/v1"
  ).replace(/\/$/, "");
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit & { skipAuthRetry?: boolean } = {}
): Promise<T> {
  const { skipAuthRetry, ...fetchInit } = init;
  const url = `${getApiBaseUrl()}${path.startsWith("/") ? path : `/${path}`}`;

  const buildHeaders = (token: string | null): Record<string, string> => ({
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...((fetchInit.headers as Record<string, string> | undefined) ?? {}),
  });

  let response: Response;
  try {
    response = await fetch(url, {
      ...fetchInit,
      credentials: "include",
      headers: buildHeaders(accessTokenGetter()),
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", SAFE_ERROR_MESSAGES.NETWORK_ERROR!);
  }

  if (response.status === 401 && !skipAuthRetry && tokenRefresher) {
    const nextToken = await tokenRefresher();
    if (nextToken) {
      try {
        response = await fetch(url, {
          ...fetchInit,
          credentials: "include",
          headers: buildHeaders(nextToken),
        });
      } catch {
        throw new ApiError(0, "NETWORK_ERROR", SAFE_ERROR_MESSAGES.NETWORK_ERROR!);
      }
    }
  }

  if (!response.ok) {
    let payload: {
      error?: { code?: string; message?: string; details?: unknown; requestId?: string };
    } = {};
    try {
      payload = (await response.json()) as typeof payload;
    } catch {
      // Non-JSON error response
    }
    const code = payload.error?.code ?? (response.status === 429 ? "TOO_MANY_REQUESTS" : "REQUEST_FAILED");
    const safeMessage = sanitizeApiErrorMessage(response.status, code, payload.error?.message);
    throw new ApiError(
      response.status,
      code,
      safeMessage,
      response.status < 500 ? payload.error?.details : undefined,
      payload.error?.requestId ?? response.headers.get("x-request-id") ?? undefined
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export async function apiDownload(path: string, filename: string): Promise<void> {
  const url = `${getApiBaseUrl()}${path.startsWith("/") ? path : `/${path}`}`;
  const token = accessTokenGetter();
  const response = await fetch(url, {
    credentials: "include",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    throw new ApiError(response.status, "DOWNLOAD_FAILED", "Could not download file.");
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}
