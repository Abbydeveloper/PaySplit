export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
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

  let response = await fetch(url, {
    ...fetchInit,
    credentials: "include",
    headers: buildHeaders(accessTokenGetter()),
  });

  if (response.status === 401 && !skipAuthRetry && tokenRefresher) {
    const nextToken = await tokenRefresher();
    if (nextToken) {
      response = await fetch(url, {
        ...fetchInit,
        credentials: "include",
        headers: buildHeaders(nextToken),
      });
    }
  }

  if (!response.ok) {
    let payload: { error?: { code?: string; message?: string; details?: unknown } } = {};
    try {
      payload = (await response.json()) as typeof payload;
    } catch {
      // Non-JSON error response
    }
    throw new ApiError(
      response.status,
      payload.error?.code ?? "REQUEST_FAILED",
      payload.error?.message ?? `Request failed with status ${response.status}`,
      payload.error?.details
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
