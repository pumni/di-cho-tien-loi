import { clearSessionCookie } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";

export async function POST() {
  try {
    await clearSessionCookie();
    return jsonOk({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
