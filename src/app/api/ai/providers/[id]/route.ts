import { z } from "zod";
import { assertHouseholdOwner, requireHousehold } from "@/lib/auth";
import { AppError, handleApiError, jsonOk } from "@/lib/errors";
import { deleteHouseholdProvider, upsertHouseholdProvider } from "@/modules/ai-config/service";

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

type RouteParams = { params: Promise<{ id: string }> };

function parseProviderId(raw: string) {
  const result = z.uuid().safeParse(raw);
  if (!result.success) {
    throw new AppError(400, "INVALID_PROVIDER_ID", "Mã nhà cung cấp AI không hợp lệ.");
  }
  return result.data;
}

export async function PATCH(req: Request, context: RouteParams) {
  try {
    const auth = await requireHousehold();
    assertHouseholdOwner(auth, "Chỉ chủ hộ mới có quyền sửa nhà cung cấp AI.");
    const { id: rawId } = await context.params;
    const id = parseProviderId(rawId);
    const body = providerBodySchema.parse(await req.json());
    const provider = await upsertHouseholdProvider(
      auth.householdId,
      id,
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
    return jsonOk(provider);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_req: Request, context: RouteParams) {
  try {
    const auth = await requireHousehold();
    assertHouseholdOwner(auth, "Chỉ chủ hộ mới có quyền xóa nhà cung cấp AI.");
    const { id: rawId } = await context.params;
    const id = parseProviderId(rawId);
    await deleteHouseholdProvider(auth.householdId, id);
    return jsonOk({ id });
  } catch (err) {
    return handleApiError(err);
  }
}
