import { getSessionUser } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";

export async function GET() {
  try {
    const user = await getSessionUser();
    return jsonOk(user);
  } catch (err) {
    return handleApiError(err);
  }
}
