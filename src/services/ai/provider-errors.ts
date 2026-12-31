export type ProviderErrorCode =
  | "PROVIDER_NOT_CONFIGURED"
  | "PROVIDER_AUTH"
  | "PROVIDER_TIMEOUT"
  | "PROVIDER_RATE_LIMIT"
  | "PROVIDER_UNAVAILABLE"
  | "PROVIDER_UNSAFE_URL"
  | "PROVIDER_MODEL_NOT_FOUND"
  | "PROVIDER_REGION_UNSUPPORTED"
  | "PROVIDER_BAD_REQUEST"
  | "PROVIDER_BAD_RESPONSE"
  | "PROVIDER_INVALID_JSON"
  | "PROVIDER_EMPTY_RESPONSE"
  | "PROVIDER_HTTP_ERROR"
  | "ALL_FILTERED_BY_ALLERGY";

/**
 * Lỗi đã được phân loại từ provider. `code` là dữ liệu an toàn để ghi log;
 * message chỉ dành cho nội bộ/chẩn đoán và không được trả nguyên văn cho client.
 */
export class ProviderError extends Error {
  readonly code: ProviderErrorCode;
  readonly statusCode?: number;
  readonly detail?: string;

  constructor(code: ProviderErrorCode, message: string, statusCode?: number, detail?: string) {
    super(message);
    this.name = "ProviderError";
    this.code = code;
    this.statusCode = statusCode;
    this.detail = detail;
  }
}

export function getSafeErrorCode(err: unknown): string {
  if (err instanceof ProviderError) return err.code;
  return "PROVIDER_ERROR";
}

const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [/AIza[0-9A-Za-z_-]{10,}/g, "[REDACTED]"],
  [/sk-[A-Za-z0-9._-]{8,}/g, "[REDACTED]"],
  [/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]"],
  [/((?:api[_-]?key|key)["'\s:=]+)[A-Za-z0-9._-]{8,}/gi, "$1[REDACTED]"],
];

/** Rút gọn body lỗi nhà cung cấp và che bí mật trước khi ghi log chẩn đoán phía server. */
export function sanitizeProviderErrorDetail(raw: unknown): string {
  let text = "";
  if (typeof raw === "string") {
    text = raw;
  } else if (raw !== null && raw !== undefined) {
    try {
      text = JSON.stringify(raw);
    } catch {
      text = String(raw);
    }
  }
  for (const [pattern, replacement] of SECRET_PATTERNS) {
    text = text.replace(pattern, replacement);
  }
  return text.replace(/\s+/g, " ").trim().slice(0, 600);
}

const VI_MESSAGES: Record<ProviderErrorCode, string> = {
  PROVIDER_NOT_CONFIGURED: "Chưa cấu hình nhà cung cấp AI cho gia đình.",
  PROVIDER_AUTH: "API key không hợp lệ hoặc không có quyền truy cập model này.",
  PROVIDER_TIMEOUT: "Nhà cung cấp AI phản hồi quá thời gian cho phép.",
  PROVIDER_RATE_LIMIT: "Nhà cung cấp AI đang giới hạn tần suất hoặc hết hạn mức.",
  PROVIDER_UNAVAILABLE: "Không thể kết nối tới nhà cung cấp AI.",
  PROVIDER_UNSAFE_URL: "URL nhà cung cấp AI không hợp lệ hoặc bị chặn vì lý do an toàn.",
  PROVIDER_MODEL_NOT_FOUND:
    "Không tìm thấy model. Hãy kiểm tra model ID chính xác và quyền truy cập của API key.",
  PROVIDER_REGION_UNSUPPORTED:
    "Nhà cung cấp AI không hỗ trợ khu vực địa lý của máy chủ hiện tại. Hãy đổi region triển khai (ví dụ Vercel Functions Region) sang quốc gia được nhà cung cấp hỗ trợ.",
  PROVIDER_BAD_REQUEST: "Provider từ chối cấu hình yêu cầu. Hãy kiểm tra model ID và tham số.",
  PROVIDER_BAD_RESPONSE: "Nhà cung cấp AI trả về phản hồi không hợp lệ.",
  PROVIDER_INVALID_JSON: "Nhà cung cấp AI không trả về JSON đúng định dạng yêu cầu.",
  PROVIDER_EMPTY_RESPONSE: "Nhà cung cấp AI trả về nội dung rỗng.",
  PROVIDER_HTTP_ERROR: "Nhà cung cấp AI trả về lỗi HTTP.",
  ALL_FILTERED_BY_ALLERGY: "Toàn bộ gợi ý của nhà cung cấp AI đã bị loại bởi bộ lọc dị ứng.",
};

export function getProviderErrorMessage(err: unknown): string {
  if (err instanceof ProviderError) return VI_MESSAGES[err.code];
  return "Không thể kết nối tới nhà cung cấp AI đã cấu hình.";
}

const REGION_UNSUPPORTED_PATTERN =
  /(?:user|client|request) location is not supported|location is not supported for the api use/i;

export function mapHttpStatusToProviderError(status: number, detail?: string): ProviderError {
  const safeDetail = detail ? sanitizeProviderErrorDetail(detail) : undefined;
  if (status === 400 && safeDetail && REGION_UNSUPPORTED_PATTERN.test(safeDetail)) {
    return new ProviderError(
      "PROVIDER_REGION_UNSUPPORTED",
      "Provider does not support the server region",
      status,
      safeDetail
    );
  }
  if (status === 401 || status === 403) {
    return new ProviderError(
      "PROVIDER_AUTH",
      `Provider rejected credentials (HTTP ${status})`,
      status,
      safeDetail
    );
  }
  if (status === 429) {
    return new ProviderError(
      "PROVIDER_RATE_LIMIT",
      "Provider rate limited the request",
      status,
      safeDetail
    );
  }
  if (status === 404) {
    return new ProviderError(
      "PROVIDER_MODEL_NOT_FOUND",
      "Provider model was not found",
      status,
      safeDetail
    );
  }
  if (status === 400) {
    return new ProviderError(
      "PROVIDER_BAD_REQUEST",
      "Provider rejected the request",
      status,
      safeDetail
    );
  }
  if (status >= 500) {
    return new ProviderError(
      "PROVIDER_UNAVAILABLE",
      `Provider unavailable (HTTP ${status})`,
      status,
      safeDetail
    );
  }
  return new ProviderError(
    "PROVIDER_HTTP_ERROR",
    `Provider returned HTTP ${status}`,
    status,
    safeDetail
  );
}
