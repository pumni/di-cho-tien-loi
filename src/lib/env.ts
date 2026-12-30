import { z } from "zod";

export const DEFAULT_DEV_AUTH_SECRET = "dev-only-insecure-secret-change-me-in-production";
export const DEFAULT_DEV_AI_ENCRYPTION_KEY = "dev-only-insecure-ai-config-encryption-key-change-me";

const envSchema = z.object({
  DATABASE_URL: z
    .string()
    .min(1)
    .default("postgresql://postgres:postgres@localhost:5432/di_cho_tien_loi"),
  AUTH_SECRET: z
    .string()
    .min(16, "AUTH_SECRET nên dài tối thiểu 16 ký tự")
    .default(DEFAULT_DEV_AUTH_SECRET),
  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_MODEL: z.string().optional().default("gemini-3.5-flash-lite"),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
  AI_PROVIDER_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
  AI_CONFIG_ENCRYPTION_KEY: z
    .string()
    .min(32, "AI_CONFIG_ENCRYPTION_KEY nên dài tối thiểu 32 ký tự ngẫu nhiên")
    .optional()
    .default(DEFAULT_DEV_AI_ENCRYPTION_KEY),
  AI_CONFIG_ENCRYPTION_KEY_VERSION: z.string().trim().min(1).max(20).optional().default("1"),
  AI_CONFIG_ENCRYPTION_KEY_PREVIOUS: z.string().optional().default(""),
  AI_CONFIG_ENCRYPTION_KEY_PREVIOUS_VERSION: z.string().trim().max(20).optional().default(""),
  AI_ALLOW_PRIVATE_ENDPOINTS: z
    .enum(["true", "false"])
    .optional()
    .default("false")
    .transform((value) => value === "true"),
  NEXT_PUBLIC_APP_URL: z.string().optional().default("http://localhost:3000"),
});

export const env = envSchema.parse({
  DATABASE_URL: process.env.DATABASE_URL,
  AUTH_SECRET: process.env.AUTH_SECRET,
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  GEMINI_MODEL: process.env.GEMINI_MODEL,
  GEMINI_TIMEOUT_MS: process.env.GEMINI_TIMEOUT_MS,
  AI_PROVIDER_TIMEOUT_MS: process.env.AI_PROVIDER_TIMEOUT_MS,
  AI_CONFIG_ENCRYPTION_KEY: process.env.AI_CONFIG_ENCRYPTION_KEY,
  AI_CONFIG_ENCRYPTION_KEY_VERSION: process.env.AI_CONFIG_ENCRYPTION_KEY_VERSION,
  AI_CONFIG_ENCRYPTION_KEY_PREVIOUS: process.env.AI_CONFIG_ENCRYPTION_KEY_PREVIOUS,
  AI_CONFIG_ENCRYPTION_KEY_PREVIOUS_VERSION: process.env.AI_CONFIG_ENCRYPTION_KEY_PREVIOUS_VERSION,
  AI_ALLOW_PRIVATE_ENDPOINTS: process.env.AI_ALLOW_PRIVATE_ENDPOINTS,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
});

if (process.env.NODE_ENV === "production" && env.AUTH_SECRET === DEFAULT_DEV_AUTH_SECRET) {
  console.warn(
    "[ENV_WARNING] AUTH_SECRET đang dùng giá trị mặc định không an toàn. Hãy cấu hình biến môi trường AUTH_SECRET >= 32 ký tự trong production."
  );
}

if (
  process.env.NODE_ENV === "production" &&
  env.AI_CONFIG_ENCRYPTION_KEY === DEFAULT_DEV_AI_ENCRYPTION_KEY
) {
  console.warn(
    "[ENV_WARNING] AI_CONFIG_ENCRYPTION_KEY đang dùng giá trị mặc định không an toàn. Hãy cấu hình khóa mã hóa riêng >= 32 ký tự ngẫu nhiên trong production."
  );
}
