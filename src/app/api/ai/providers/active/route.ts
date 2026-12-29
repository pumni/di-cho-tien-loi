import { z } from "zod";
import { assertHouseholdOwner, requireHousehold } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { selectHouseholdProvider } from "@/modules/ai-config/service";

const activeProviderSchema = z.object({ providerId: z.uuid().nullable() });

export async function PUT(req: Request) {
  try {
    const auth = await requireHousehold();
    assertHouseholdOwner(auth, "Chỉ chủ hộ mới có quyền chọn nhà cung cấp AI.");
    const body = activeProviderSchema.parse(await req.json());
    await selectHouseholdProvider(auth.householdId, body.providerId);
    return jsonOk({ providerId: body.providerId });
  } catch (err) {
    return handleApiError(err);
  }
}
