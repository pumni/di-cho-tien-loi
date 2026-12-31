import { z } from "zod";
import { assertHouseholdOwner, requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import {
  getHouseholdProvidersOverview,
  upsertHouseholdProvider,
} from "@/modules/ai-config/service";

const providerBodySchema = z
  .object({
    displayName: z.string().trim().min(1).max(80).optional(),
    kind: z.enum(["gemini", "openai_compatible"]),
    baseUrl: z.string().trim().max(500).optional().nullable(),
    model: z.string().trim().min(1, "Vui lòng nhập tên model").max(120),
    apiKey: z.string().trim().max(500).optional(),
  })
  .refine((data) => data.kind === "gemini" || Boolean(data.baseUrl), {
    message: "Vui lòng nhập URL endpoint cho provider.",
    path: ["baseUrl"],
  });

export async function GET() {
  try {
    const auth = await requireHousehold();
    const overview = await getHouseholdProvidersOverview(auth);
    return jsonOk(overview);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireHousehold();
    assertHouseholdOwner(auth, "Chỉ chủ hộ mới có quyền thêm nhà cung cấp AI.");
    const body = providerBodySchema.parse(await req.json());
    const provider = await upsertHouseholdProvider(
      auth.householdId,
      null,
      {
        displayName:
          body.displayName || (body.kind === "gemini" ? "Gemini tùy chỉnh" : "Provider tùy chỉnh"),
        kind: body.kind,
        baseUrl: body.baseUrl ?? null,
        model: body.model,
        apiKey: body.apiKey,
      },
      auth.userId
    );
    return jsonOk(provider, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
