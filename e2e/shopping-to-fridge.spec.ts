import { expect, test } from "@playwright/test";
import { Pool } from "pg";
import { requireTestDatabaseUrl } from "../scripts/with-test-database";

let createdListId: string | null = null;
let createdFridgeItemId: string | null = null;
let cleanupPool: Pool | null = null;

test.beforeAll(() => {
  const testDatabaseUrl = requireTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  if (process.env.DATABASE_URL !== testDatabaseUrl) {
    throw new Error("E2E chỉ được chạy qua test:e2e với DB test riêng.");
  }
  cleanupPool = new Pool({ connectionString: testDatabaseUrl });
});

test.afterAll(async () => {
  await cleanupPool?.end();
});

test.afterEach(async ({ page }) => {
  const request = page.context().request;
  if (createdFridgeItemId) {
    await cleanupPool?.query("DELETE FROM inventory_transactions WHERE fridge_item_id = $1", [
      createdFridgeItemId,
    ]);
    const fridgeResponse = await request.delete(`/api/fridge/${createdFridgeItemId}`);
    expect(fridgeResponse.ok()).toBe(true);
  }
  if (createdListId) {
    const listResponse = await request.delete(`/api/shopping-lists/${createdListId}`);
    expect(listResponse.ok()).toBe(true);
  }
  createdListId = null;
  createdFridgeItemId = null;
});

test("mua thực phẩm, chuyển vào tủ lạnh và ghi nhận đã sử dụng", async ({ page }) => {
  const runId = crypto.randomUUID().slice(0, 8);
  const listTitle = `E2E cuối tuần ${runId}`;
  const itemName = "Bí đỏ";

  await page.goto("/login");
  await page.getByRole("button", { name: "Chủ hộ (Demo)" }).click();
  const loginResponsePromise = page.waitForResponse((response) => {
    return new URL(response.url()).pathname === "/api/auth/login";
  });
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  expect((await loginResponsePromise).status()).toBe(200);
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/shopping");
  await expect(page.getByRole("heading", { name: "Danh sách mua sắm" })).toBeVisible();
  await page.getByRole("button", { name: "Mới", exact: true }).click();

  const createListResponsePromise = page.waitForResponse((response) => {
    return (
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === "/api/shopping-lists"
    );
  });
  const createDialog = page.getByRole("dialog");
  await createDialog.getByLabel("Tên danh sách").fill(listTitle);
  await createDialog.getByRole("button", { name: "Tạo danh sách", exact: true }).click();
  const createListResponse = await createListResponsePromise;
  expect(createListResponse.status()).toBe(201);
  const createdList = (await createListResponse.json()) as { data: { id: string } };
  createdListId = createdList.data.id;
  await expect(page.getByText(listTitle, { exact: true }).first()).toBeVisible();

  await page.getByLabel("Tên thực phẩm").fill(itemName);
  await page.getByLabel("Số lượng").fill("500");
  const addItemResponsePromise = page.waitForResponse((response) => {
    return (
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === `/api/shopping-lists/${createdListId}/items`
    );
  });
  await page.getByRole("button", { name: "Thêm", exact: true }).click();
  expect((await addItemResponsePromise).ok()).toBe(true);
  await expect(page.getByText(itemName, { exact: true }).first()).toBeVisible();

  const purchasedResponsePromise = page.waitForResponse((response) => {
    return (
      response.request().method() === "PATCH" &&
      new URL(response.url()).pathname.startsWith(`/api/shopping-lists/${createdListId}/items/`)
    );
  });
  await page.getByRole("button", { name: `Đánh dấu đã mua ${itemName}` }).click();
  expect((await purchasedResponsePromise).ok()).toBe(true);

  const moveButton = page.getByRole("button", { name: "Chuyển vào tủ (1)" });
  await expect(moveButton).toBeVisible();
  await moveButton.click();
  const moveDialog = page.getByRole("dialog");
  await expect(
    moveDialog.getByRole("heading", { name: "Chuyển thực phẩm vào tủ lạnh" })
  ).toBeVisible();
  const moveResponsePromise = page.waitForResponse((response) => {
    return (
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === `/api/shopping-lists/${createdListId}/move-to-fridge`
    );
  });
  await moveDialog.getByRole("button", { name: "Xác nhận nhập kho (1)" }).click();
  const moveResponse = await moveResponsePromise;
  expect(moveResponse.status()).toBe(200);
  const moveResult = (await moveResponse.json()) as {
    data: { createdItems: Array<{ id: string }> };
  };
  createdFridgeItemId = moveResult.data.createdItems[0]?.id ?? null;
  expect(createdFridgeItemId).toBeTruthy();

  await page.goto("/fridge");
  await expect(page.getByRole("heading", { name: "Tủ lạnh & Tồn kho" })).toBeVisible();
  const fridgeRow = page.getByRole("listitem").filter({ hasText: itemName });
  await expect(fridgeRow).toContainText("500 g");
  await fridgeRow.getByRole("button", { name: "Đã dùng", exact: true }).click();

  const consumeDialog = page.getByRole("dialog");
  await expect(consumeDialog.getByRole("heading", { name: "Ghi nhận đã sử dụng" })).toBeVisible();
  await consumeDialog.getByLabel("Số lượng sử dụng").fill("100");
  const consumeResponsePromise = page.waitForResponse((response) => {
    return (
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === `/api/fridge/${createdFridgeItemId}/consume`
    );
  });
  await consumeDialog.getByRole("button", { name: "Xác nhận trừ kho" }).click();
  expect((await consumeResponsePromise).status()).toBe(200);
  await expect(fridgeRow).toContainText("400 g");
});
