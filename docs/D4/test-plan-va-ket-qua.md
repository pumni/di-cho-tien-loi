# D4 — Kế hoạch kiểm thử & Kết quả

## 1. Phạm vi & Chiến lược kiểm thử

1. **Unit Test tự động (`tests/core.test.ts` — chạy bằng `bun test`):**
   - Quy đổi đơn vị tính (`UnitConverter`: `kg <-> g`, `l <-> ml`, chặn quy đổi khác chiều).
   - Chuẩn hóa văn bản tiếng Việt & tính số ngày còn lại đến hạn dùng (`normalizeText`, `daysUntil`).
   - Hậu xử lý AI (`RecommendationPostProcessor`): parse JSON có bọc markdown fence, đối chiếu nguyên liệu với tủ lạnh (có quy đổi đơn vị & gắn cờ sắp hết hạn), lọc bỏ món vi phạm dị ứng cứng.
   - Cơ chế chịu lỗi (`MealRecommendationFacade`): mô phỏng provider đang chọn timeout/lỗi → chuyển sang `RuleBasedFallbackStrategy`.
   - BYOK helpers: mã hóa/giải mã API key, mask key, phân loại metadata provider và kiểm tra URL outbound/SSRF.
2. **Integration Test đầu-cuối (`tests/integration.test.ts` — chạy trực tiếp trên PostgreSQL Docker):**
   - **Luồng 1:** Tạo danh sách mua sắm → tick đã mua → chuyển vào tủ lạnh (transaction) → trừ tồn kho có quy đổi đơn vị (`0.2 kg` từ `500 g` còn `300 g`) → kiểm tra lịch sử `purchase` và `consume`.
   - **Luồng 2:** Lập thực đơn tuần → tính nguyên liệu thiếu → đánh dấu **"Đã nấu"** → gọi `MealRecommendationFacade` với provider cấu hình (Gemini mặc định hoặc BYOK), có lọc dị ứng cứng & ưu tiên đồ sắp hết hạn.
   - Tự dọn sạch toàn bộ dữ liệu test trong `afterAll`.

## 2. Bộ Test Case chính

| Mã TC | Chức năng | Đầu vào / Thao tác | Loại ca | Kết quả mong đợi | Trạng thái |
|---|---|---|:---:|---|:---:|
| `TC-UNIT-01` | Đổi đơn vị | `0.5 kg` → `g` | Hợp lệ | `500` | PASS (auto) |
| `TC-UNIT-02` | Đổi đơn vị | `2 qua` → `kg` | Ngoại lệ | Ném lỗi không tương thích | PASS (auto) |
| `TC-AI-01` | Parse JSON AI | JSON bọc ```` ```json ```` | Biên | Parse sạch mảng món ăn | PASS (auto) |
| `TC-AI-02` | Đối chiếu kho | Món cần `0.3 kg` cà chua, kho có `400 g` (còn 1 ngày) | Hợp lệ | Gắn cờ `usesExpiringItems`, đánh dấu đủ | PASS (auto) |
| `TC-AI-03` | Lọc dị ứng | Dị ứng `hải sản`, có món `Tôm rim tỏi` | Ngoại lệ | Loại bỏ hoàn toàn món chứa dị ứng | PASS (auto) |
| `TC-AI-04` | Fallback AI | Provider đang chọn ném timeout | Ngoại lệ | Chuyển sang `fallback_rule_based`, trả banner rõ ràng | PASS (auto) |
| `TC-E2E-01` | Mua sắm → Kho → Trừ | Mua `500 g`, chuyển kho, dùng `0.2 kg` | Hợp lệ | Tồn kho `300 g`, có cả tx `purchase` & `consume` | PASS (auto) |
| `TC-E2E-02` | Thực đơn → Nấu → AI | Đánh dấu đã nấu & gọi provider cấu hình | Hợp lệ | Trả ≥ 1 món an toàn đúng ràng buộc | PASS (auto) |
| `TC-AUTH-01` | RBAC / Riêng tư | User khác truy cập danh sách mua sắm `isShared = false` | Ngoại lệ | Trả lỗi `403 FORBIDDEN` | PASS (auto) |
| `TC-ERR-01` | Validate UUID | `parseUuid("not-a-uuid")` | Ngoại lệ | Ném `400 INVALID_ID` thay vì `500` | PASS (auto) |
| `TC-ERR-02` | Map lỗi PostgreSQL | `22P02` / `23505` / `23503` | Ngoại lệ | Trả HTTP `400` / `409` tiếng Việt | PASS (auto) |
| `TC-AI-05` | Alias dị ứng VN | Dị ứng `hải sản`, món `Canh chua tôm` không có `allergenTags` | Ngoại lệ | Loại bỏ chính xác nhờ từ điển alias tiếng Việt | PASS (auto) |
| `TC-AI-06` | Gộp nhiều lô AI | 2 lô cà chua (`200 g` + `0.3 kg`) + thiếu hành tây | Biên | Gộp đủ `500 g`, `matchRatio = 0.5`, gắn cờ sắp hết hạn | PASS (auto) |
| `TC-E2E-03` | FIFO & dedup thông báo | 2 lô bí đỏ (`150 g` +1n, `400 g` +7n), nấu cần `300 g`, đồng thời gọi `syncExpiryNotifications` | Hợp lệ / Biên | Chỉ sinh 1 notification; trừ hết lô +1n (`consumed`) & còn `250 g` lô +7n | PASS (auto) |
| `TC-CAT-01` | Khớp danh mục nguyên liệu | Tra `Thịt băm`, `Tôm sú`, `ingredientId`, và nguyên liệu lạ | Hợp lệ / Biên | Khớp đúng `thit-gia-cam`, `thuy-hai-san`, fallback `do-kho-tinh-bot` | PASS (auto) |
| `TC-RL-01` | Rate limit AI | 2 yêu cầu hợp lệ trong 10s, yêu cầu thứ 3 vượt ngưỡng | Ngoại lệ | Cho phép 2, chặn thứ 3 kèm `retryAfterSeconds`, mở lại sau cửa sổ | PASS (auto) |
| `TC-REP-01` | Quy đổi khối lượng báo cáo | Trộn `g`, `kg`, `ml`, `qua` và `adjust` | Hợp lệ | Cộng gộp đúng `kg`, `lít`, `đv đếm` và tách riêng `adjust` | PASS (auto) |
| `TC-SSE-01` | SSE event bus mua sắm | Gửi event cho hộ `hh-1` và `hh-2`, sau đó unsubscribe | Hợp lệ / Cô lập | Chỉ subscriber `hh-1` nhận đúng event trước khi hủy đăng ký | PASS (auto) |

## 3. Kết quả kiểm thử
- `bun run typecheck`: **đạt**; `bun test tests/core.test.ts`: **35 pass, 0 fail** (`118 expect()` assertions); `bun test`: **40 pass, 0 fail** trên 2 file; `bun run build`: **đạt**.
- Biome trên các file thuộc phạm vi provider: **đạt**. `bun run check` vẫn thất bại ở bước lint toàn repo do 22 lỗi format trong các file CRLF cũ (có `README.md`); không có lỗi format ở nhóm file provider đã kiểm tra riêng.
- Integration test chạy với PostgreSQL Docker và provider cấu hình trong môi trường, **đạt**.

## 4. Ghi nhận lỗi & Cách khắc phục (Bug Log)
| Mã lỗi | Mô tả | Nguyên nhân | Cách khắc phục |
|---|---|---|---|
| `BUG-01` | Tham gia nhóm gia đình (`/api/family/join`) nhưng vẫn thấy dữ liệu household cá nhân cũ | `getSessionUser()` chỉ query `.limit(1)` không `orderBy`, chưa có `activeHouseholdId` | Bổ sung `activeHouseholdId` đã ký HMAC trong session cookie, xác thực quyền thành viên trước khi áp dụng, fallback theo `joinedAt DESC` |
| `BUG-02` | `PATCH /api/fridge/[id]` sửa `quantity` làm lệch báo cáo tồn kho | Không ghi `inventory_transactions` khi điều chỉnh thủ công | Bọc `db.transaction`, tự ghi `txType: "adjust"` với `quantityDelta` và đồng bộ `status` |
| `BUG-03` | `PATCH /api/admin/users` có thể nhận body rỗng hoặc admin tự khóa chính mình | Thiếu guard `EMPTY_UPDATE`, `404`, và kiểm tra `body.id === auth.userId` | Bổ sung guard `EMPTY_UPDATE`, `NOT_FOUND`, `CANNOT_DISABLE_SELF`, `CANNOT_DEMOTE_SELF` |
| `BUG-04` | Danh sách mua sắm riêng tư (`isShared = false`) chưa được chặn ở backend | `ShoppingService` chỉ lọc theo `householdId` | Bổ sung kiểm tra `or(isShared = true, createdBy = userId)` và trả `403 FORBIDDEN` khi truy cập trái phép |
| `BUG-05` | Timeout ở `GeminiStrategy` vẫn để request HTTP chạy ngầm | `Promise.race` không hủy request bằng `AbortController` | Bổ sung `AbortController` + `abortSignal` + `clearTimeout` trong `finally`, tái sử dụng client và thêm `responseJsonSchema` |
| `BUG-06` | Sử dụng API Zod v3 cũ (`z.string().uuid()` / `.email()`) trên Zod v4 | Chưa nâng cấp syntax | Migrate toàn bộ 9 vị trí sang `z.uuid()` / `z.email()` |
| `BUG-07` | Dynamic routes `[id]` và lỗi PostgreSQL (`22P02`, `23503`, `23505`) trả `500` thay vì `400`/`409` | Thiếu validate UUID đầu vào và thiếu mapper lỗi PG trong `handleApiError` | Bổ sung `parseUuid()`, date regex query cho `/api/meal-plans`, map lỗi PG trong `src/lib/errors.ts` và áp dụng cho toàn bộ route động |
| `BUG-08` | `MealPlanService` bỏ qua tỷ lệ khẩu phần & không trừ FIFO qua nhiều lô | Dùng `find()` không `orderBy`, không nhân `entry.servings / recipe.servings`, thiếu row lock | Sắp xếp `expiryDate ASC`, bổ sung `.for("update")`, cộng dồn trừ nhiều lô và thêm `GET /api/meal-plans/entries/[entryId]/cook` để xem trước |
| `BUG-09` | `RecommendationPostProcessor` chỉ xét 1 lô, `matchRatio` lệch & thiếu alias dị ứng tiếng Việt | Dùng `find()` và kiểm chuỗi nguyên văn | Gộp nhiều lô quy đổi đơn vị, tính `matchRatio` theo tỷ lệ thực, thêm `ALLERGY_ALIASES` và word-boundary cho từ ngắn |
| `BUG-10` | `syncExpiryNotifications` có thể sinh thông báo trùng khi gọi đồng thời | Thiếu unique index DB | Thêm `uq_notifications_household_item_type` trong `src/db/schema.ts` và `.onConflictDoNothing()` |
| `BUG-11` | `member` có thể tự đổi `isShared` hoặc xóa danh sách của `owner`; `favorite` không check tồn tại | Thiếu kiểm tra creator/owner & existence check | Siết quyền `PATCH`/`DELETE` `shopping-lists/[id]` và kiểm tra `recipes` tồn tại trước khi toggle favorite |
| `BUG-12` | `register` chưa gắn `activeHouseholdId` vào cookie; `AUTH_SECRET` mặc định thiếu cảnh báo production | Bỏ qua tham số thứ 3 & thiếu warning | Truyền `created.household.id` vào `setSessionCookie` và thêm `console.warn` trong `src/lib/env.ts` khi chạy production |
