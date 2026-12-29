export type ProviderErrorCode =
  | "PROVIDER_NOT_CONFIGURED"
  | "PROVIDER_AUTH"
  | "PROVIDER_TIMEOUT"
  | "PROVIDER_RATE_LIMIT"
  | "PROVIDER_UNAVAILABLE"
  | "PROVIDER_UNSAFE_URL"
  | "PROVIDER_MODEL_NOT_FOUND"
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
  constructor(
    public readonly code: ProviderErrorCode,
    message: string,
    public readonly statusCode?: number
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

export function getSafeErrorCode(err: unknown): string {
  if (err instanceof ProviderError) return err.code;
  return "PROVIDER_ERROR";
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

export function mapHttpStatusToProviderError(status: number): ProviderError {
  if (status === 401 || status === 403) {
    return new ProviderError(
      "PROVIDER_AUTH",
      `Provider rejected credentials (HTTP ${status})`,
      status
    );
  }
  if (status === 429) {
    return new ProviderError("PROVIDER_RATE_LIMIT", "Provider rate limited the request", status);
  }
  if (status === 404) {
    return new ProviderError("PROVIDER_MODEL_NOT_FOUND", "Provider model was not found", status);
  }
  if (status === 400) {
    return new ProviderError("PROVIDER_BAD_REQUEST", "Provider rejected the request", status);
  }
  if (status >= 500) {
    return new ProviderError(
      "PROVIDER_UNAVAILABLE",
      `Provider unavailable (HTTP ${status})`,
      status
    );
  }
  return new ProviderError("PROVIDER_HTTP_ERROR", `Provider returned HTTP ${status}`, status);
}
