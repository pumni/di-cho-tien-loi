import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { AuthContext } from "@/lib/auth";
import { AppError } from "@/lib/errors";

const authContext: AuthContext & { householdId: string } = {
  userId: "00000000-0000-4000-8000-000000000001",
  email: "route-test@example.local",
  fullName: "Route Tester",
  role: "owner",
  householdId: "00000000-0000-4000-8000-000000000002",
  householdRole: "owner",
};

const requireHouseholdMock = mock(async () => authContext);
const consumeMock = mock(
  async (
    _itemId: string,
    _householdId: string,
    _actorId: string,
    _quantity: number,
    _unitCode?: string,
    _reason?: string
  ) => ({ id: "00000000-0000-4000-8000-000000000003", quantity: "75" })
);

mock.module("@/lib/auth", () => ({ requireHousehold: requireHouseholdMock }));
mock.module("@/modules/fridge/service", () => ({
  fridgeService: { consume: consumeMock },
}));

const route = await import("../src/app/api/fridge/[id]/consume/route");
const itemId = "00000000-0000-4000-8000-000000000003";

function request(body: unknown) {
  return new Request(`http://localhost/api/fridge/${itemId}/consume`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function context(id = itemId): Parameters<typeof route.POST>[1] {
  return { params: Promise.resolve({ id }) };
}

describe("POST /api/fridge/[id]/consume", () => {
  beforeEach(() => {
    requireHouseholdMock.mockImplementation(async () => authContext);
    consumeMock.mockClear();
  });

  test("rejects unauthenticated requests with the public 401 contract", async () => {
    requireHouseholdMock.mockRejectedValue(
      new AppError(401, "UNAUTHORIZED", "Bạn cần đăng nhập để thực hiện thao tác này.")
    );

    const response = await route.POST(request({ quantity: 1 }), context());
    const payload = await response.json();

    expect(response.status).toBe(401);
    expect(payload.error.code).toBe("UNAUTHORIZED");
    expect(consumeMock).not.toHaveBeenCalled();
  });

  test("rejects a non-positive quantity before calling the service", async () => {
    const response = await route.POST(request({ quantity: 0 }), context());
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload.error.code).toBe("VALIDATION_ERROR");
    expect(consumeMock).not.toHaveBeenCalled();
  });

  test("passes authenticated household identity and validated input to the service", async () => {
    const response = await route.POST(
      request({ quantity: "0.25", unitCode: "kg", reason: "Bữa tối" }),
      context()
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.data).toEqual({ id: itemId, quantity: "75" });
    expect(consumeMock).toHaveBeenCalledWith(
      itemId,
      authContext.householdId,
      authContext.userId,
      0.25,
      "kg",
      "Bữa tối"
    );
  });
});
