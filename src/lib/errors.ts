import { NextResponse } from "next/server";
import { ZodError, z } from "zod";

const uuidSchema = z.uuid();

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function parseUuid(value: string, label = "Mã định danh"): string {
  const result = uuidSchema.safeParse(value);
  if (!result.success) {
    throw new AppError(400, "INVALID_ID", `${label} không hợp lệ.`);
  }
  return result.data;
}

export function jsonOk<T>(data: T, status = 200, meta?: Record<string, unknown>) {
  return NextResponse.json(meta ? { data, meta } : { data }, { status });
}

interface PgErrorLike {
  code?: string;
  cause?: { code?: string };
}

function getPgErrorCode(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined;
  const e = err as PgErrorLike;
  return e.code ?? e.cause?.code;
}

export function handleApiError(err: unknown) {
  if (err instanceof AppError) {
    return NextResponse.json(
      {
        error: {
          code: err.code,
          message: err.message,
          details: err.details,
        },
      },
      { status: err.statusCode }
    );
  }

  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Dữ liệu đầu vào không hợp lệ.",
          details: err.issues.map((i) => ({
            path: i.path.join("."),
            message: i.message,
          })),
        },
      },
      { status: 400 }
    );
  }

  const pgCode = getPgErrorCode(err);
  if (pgCode === "22P02") {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_FORMAT",
          message: "Định dạng dữ liệu hoặc mã định danh không hợp lệ.",
        },
      },
      { status: 400 }
    );
  }
  if (pgCode === "23505") {
    return NextResponse.json(
      {
        error: {
          code: "DUPLICATE_ENTRY",
          message: "Dữ liệu đã tồn tại trong hệ thống.",
        },
      },
      { status: 409 }
    );
  }
  if (pgCode === "23503") {
    return NextResponse.json(
      {
        error: {
          code: "REFERENCE_CONFLICT",
          message: "Không thể thực hiện thao tác do dữ liệu đang được liên kết ở nơi khác.",
        },
      },
      { status: 409 }
    );
  }

  console.error("[API_ERROR]", err);
  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.",
      },
    },
    { status: 500 }
  );
}
