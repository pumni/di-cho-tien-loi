export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ApiFetchOptions extends Omit<RequestInit, "body"> {
  json?: unknown;
}

interface ApiResponseBody<T> {
  data?: T;
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return error.message;
  return fallback;
}

/**
 * Lớp transport phía client cho các Route Handler nội bộ.
 * Chuẩn hóa envelope `{ data }` / `{ error }` và lỗi mạng sang `ApiError` (tiếng Việt).
 * Không chứa business logic — mọi quy tắc nghiệp vụ vẫn nằm ở tầng Service/Route Handler.
 */
export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { json, headers, ...init } = options;

  if (init.signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }

  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      ...(json !== undefined ? { body: JSON.stringify(json) } : {}),
    });
  } catch (error) {
    if (isAbortError(error)) throw error;
    throw new ApiError(0, "NETWORK_ERROR", "Không thể kết nối máy chủ.");
  }

  let body: ApiResponseBody<T> | null = null;
  try {
    body = (await response.json()) as ApiResponseBody<T>;
  } catch (error) {
    if (isAbortError(error)) throw error;
    // Phản hồi không phải JSON (hiếm gặp) sẽ rơi vào nhánh lỗi bên dưới.
  }

  if (!response.ok) {
    throw new ApiError(
      response.status,
      body?.error?.code ?? "HTTP_ERROR",
      body?.error?.message ?? `Yêu cầu thất bại (${response.status}).`,
      body?.error?.details
    );
  }

  if (!body || !("data" in body)) {
    throw new ApiError(response.status, "INVALID_RESPONSE", "Phản hồi từ máy chủ không hợp lệ.");
  }

  return body.data as T;
}
