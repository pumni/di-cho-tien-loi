import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z
    .string()
    .min(1)
    .default("postgresql://postgres:postgres@localhost:5432/di_cho_tien_loi"),
  AUTH_SECRET: z
    .string()
    .min(16, "AUTH_SECRET nên dài tối thiểu 16 ký tự")
    .default("dev-only-insecure-secret-change-me-in-production"),
  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_MODEL: z.string().optional().default("gemini-3.5-flash-lite"),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),
  NEXT_PUBLIC_APP_URL: z.string().optional().default("http://localhost:3000"),
});

export const env = envSchema.parse({
  DATABASE_URL: process.env.DATABASE_URL,
  AUTH_SECRET: process.env.AUTH_SECRET,
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  GEMINI_MODEL: process.env.GEMINI_MODEL,
  GEMINI_TIMEOUT_MS: process.env.GEMINI_TIMEOUT_MS,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
});

if (
  process.env.NODE_ENV === "production" &&
  env.AUTH_SECRET === "dev-only-insecure-secret-change-me-in-production"
) {
  console.warn(
    "[ENV_WARNING] AUTH_SECRET đang dùng giá trị mặc định không an toàn. Hãy cấu hình biến môi trường AUTH_SECRET >= 32 ký tự trong production."
  );
}
