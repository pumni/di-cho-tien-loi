import { z } from "zod";
import { assertHouseholdOwner, requireHousehold } from "@/lib/auth";
import { AppError, handleApiError, jsonOk } from "@/lib/errors";
import { checkRateLimit } from "@/lib/rate-limit";
import { testProviderConnection } from "@/modules/ai-config/service";

const testConnectionSchema = z
  .object({
    providerId: z.uuid().optional(),
    kind: z.enum(["gemini", "openai_compatible"]),
    baseUrl: z.string().trim().max(500).optional().nullable(),
    model: z.string().trim().min(1, "Vui lòng nhập tên model").max(120),
    apiKey: z.string().trim().max(500).optional(),
  })
  .refine((data) => data.kind === "gemini" || Boolean(data.baseUrl), {
    message: "Vui lòng nhập URL endpoint cho provider.",
    path: ["baseUrl"],
  });

export async function POST(req: Request) {
  try {
    const auth = await requireHousehold();
    assertHouseholdOwner(auth, "Chỉ chủ hộ mới có quyền kiểm tra cấu hình nhà cung cấp AI.");

    const limit = checkRateLimit(`ai-provider-test:${auth.householdId}:${auth.userId}`, 10, 60_000);
    if (!limit.allowed) {
      throw new AppError(
        429,
        "RATE_LIMITED",
        `Bạn đã kiểm tra kết nối quá nhiều lần. Vui lòng thử lại sau ${limit.retryAfterSeconds} giây.`
      );
    }

    const body = testConnectionSchema.parse(await req.json().catch(() => ({})));
    const result = await testProviderConnection(auth.householdId, body);
    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
