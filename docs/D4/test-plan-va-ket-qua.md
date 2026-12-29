# D4 — Kế hoạch kiểm thử & Kết quả

## 1. Phạm vi & Chiến lược kiểm thử

1. **Unit Test tự động (`tests/core.test.ts` — chạy bằng `bun test`):**
   - Quy đổi đơn vị tính (`UnitConverter`: `kg <-> g`, `l <-> ml`, chặn quy đổi khác chiều).
   - Chuẩn hóa văn bản tiếng Việt & tính số ngày còn lại đến hạn dùng (`normalizeText`, `daysUntil`).
   - Hậu xử lý AI (`RecommendationPostProcessor`): parse JSON có bọc markdown fence, đối chiếu nguyên liệu với tủ lạnh (có quy đổi đơn vị & gắn cờ sắp hết hạn), lọc bỏ món vi phạm dị ứng cứng.
   - Cơ chế chịu lỗi (`MealRecommendationFacade`): mô phỏng Gemini timeout/lỗi → tự động chuyển sang `RuleBasedFallbackStrategy`.
2. **Integration Test đầu-cuối (`tests/integration.test.ts` — chạy trực tiếp trên PostgreSQL Docker):**
   - **Luồng 1:** Tạo danh sách mua sắm → tick đã mua → chuyển vào tủ lạnh (transaction) → trừ tồn kho có quy đổi đơn vị (`0.2 kg` từ `500 g` còn `300 g`) → kiểm tra lịch sử `purchase` và `consume`.
   - **Luồng 2:** Lập thực đơn tuần → tính nguyên liệu thiếu → đánh dấu **"Đã nấu"** → gọi `MealRecommendationFacade` thật với **`gemini-3.5-flash-lite`** (có lọc dị ứng cứng & ưu tiên đồ sắp hết hạn).
   - Tự dọn sạch toàn bộ dữ liệu test trong `afterAll`.

## 2. Bộ Test Case chính

| Mã TC | Chức năng | Đầu vào / Thao tác | Loại ca | Kết quả mong đợi | Trạng thái |
|---|---|---|:---:|---|:---:|
| `TC-UNIT-01` | Đổi đơn vị | `0.5 kg` → `g` | Hợp lệ | `500` | PASS (auto) |
| `TC-UNIT-02` | Đổi đơn vị | `2 qua` → `kg` | Ngoại lệ | Ném lỗi không tương thích | PASS (auto) |
| `TC-AI-01` | Parse JSON AI | JSON bọc ```` ```json ```` | Biên | Parse sạch mảng món ăn | PASS (auto) |
| `TC-AI-02` | Đối chiếu kho | Món cần `0.3 kg` cà chua, kho có `400 g` (còn 1 ngày) | Hợp lệ | Gắn cờ `usesExpiringItems`, đánh dấu đủ | PASS (auto) |
| `TC-AI-03` | Lọc dị ứng | Dị ứng `hải sản`, có món `Tôm rim tỏi` | Ngoại lệ | Loại bỏ hoàn toàn món chứa dị ứng | PASS (auto) |
| `TC-AI-04` | Fallback AI | Primary strategy ném `GEMINI_TIMEOUT` | Ngoại lệ | Chuyển sang `fallback_rule_based`, trả banner rõ ràng | PASS (auto) |
| `TC-E2E-01` | Mua sắm → Kho → Trừ | Mua `500 g`, chuyển kho, dùng `0.2 kg` | Hợp lệ | Tồn kho `300 g`, có cả tx `purchase` & `consume` | PASS (auto) |
| `TC-E2E-02` | Thực đơn → Nấu → AI | Đánh dấu đã nấu & gọi Gemini 3.5 Flash Lite | Hợp lệ | Trả ≥ 1 món an toàn đúng ràng buộc | PASS (auto) |
| `TC-AUTH-01` | RBAC Admin | Tài khoản `member` gọi `/api/admin/metrics` | Ngoại lệ | HTTP `403 Forbidden` | Đã kiểm mã nguồn |

## 3. Kết quả kiểm thử
- Lệnh unit test: `bun test tests/core.test.ts` → **9 pass, 0 fail** (22 `expect()` assertions, ~127 ms).
- Lệnh tích hợp (khi Docker PostgreSQL 16 đang chạy): `bun test` (bao gồm `tests/integration.test.ts`).
- Kiểm tra TypeScript strict (`bun run typecheck`): **0 lỗi**.
- Build production (`bun run build`): xem trạng thái lần chạy mới nhất.

## 4. Ghi nhận lỗi & Cách khắc phục (Bug Log)
| Mã lỗi | Mô tả | Nguyên nhân | Cách khắc phục |
|---|---|---|---|
| `BUG-01` | Tham gia nhóm gia đình (`/api/family/join`) nhưng vẫn thấy dữ liệu household cá nhân cũ | `getSessionUser()` chỉ query `.limit(1)` không `orderBy`, chưa có `activeHouseholdId` | Bổ sung `activeHouseholdId` đã ký HMAC trong session cookie, xác thực quyền thành viên trước khi áp dụng, fallback theo `joinedAt DESC` |
| `BUG-02` | `PATCH /api/fridge/[id]` sửa `quantity` làm lệch báo cáo tồn kho | Không ghi `inventory_transactions` khi điều chỉnh thủ công | Bọc `db.transaction`, tự ghi `txType: "adjust"` với `quantityDelta` và đồng bộ `status` |
| `BUG-03` | `PATCH /api/admin/users` có thể nhận body rỗng hoặc admin tự khóa chính mình | Thiếu guard `EMPTY_UPDATE`, `404`, và kiểm tra `body.id === auth.userId` | Bổ sung guard `EMPTY_UPDATE`, `NOT_FOUND`, `CANNOT_DISABLE_SELF`, `CANNOT_DEMOTE_SELF` |
| `BUG-04` | Danh sách mua sắm riêng tư (`isShared = false`) chưa được chặn ở backend | `ShoppingService` chỉ lọc theo `householdId` | Bổ sung kiểm tra `or(isShared = true, createdBy = userId)` và trả `403 FORBIDDEN` khi truy cập trái phép |
| `BUG-05` | Timeout ở `GeminiStrategy` vẫn để request HTTP chạy ngầm | `Promise.race` không hủy request bằng `AbortController` | Bổ sung `AbortController` + `abortSignal` + `clearTimeout` trong `finally`, tái sử dụng client và thêm `responseJsonSchema` |
| `BUG-06` | Sử dụng API Zod v3 cũ (`z.string().uuid()` / `.email()`) trên Zod v4 | Chưa nâng cấp syntax | Migrate toàn bộ 9 vị trí sang `z.uuid()` / `z.email()` |
