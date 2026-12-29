# D4 — Kế hoạch kiểm thử & Kết quả

## 1. Phạm vi & Chiến lược kiểm thử

1. **Unit Test tự động (`tests/core.test.ts` — chạy bằng `bun test`):**
   - Quy đổi đơn vị tính (`UnitConverter`: `kg <-> g`, `l <-> ml`, chặn quy đổi khác chiều).
   - Chuẩn hóa văn bản tiếng Việt & tính số ngày còn lại đến hạn dùng (`normalizeText`, `daysUntil`).
   - Hậu xử lý AI (`RecommendationPostProcessor`): parse JSON có bọc markdown fence, đối chiếu nguyên liệu với tủ lạnh (có quy đổi đơn vị & gắn cờ sắp hết hạn), lọc bỏ món vi phạm dị ứng cứng.
   - Cơ chế chịu lỗi (`MealRecommendationFacade`): mô phỏng Gemini timeout/lỗi → tự động chuyển sang `RuleBasedFallbackStrategy`.
2. **Kiểm thử luồng đầu-cuối (Integration / Manual E2E):**
   - **Luồng 1:** Đăng nhập → Tạo danh sách mua sắm → Thêm mặt hàng → Tick `đã mua` → Bấm **"Chuyển vào tủ lạnh"** → Kiểm tra tồn kho & lịch sử `purchase`.
   - **Luồng 2:** Mở **Gợi ý món ăn AI** → Chỉnh ràng buộc dị ứng & ưu tiên đồ sắp hết hạn → Kiểm tra kết quả (cả khi có Gemini key và khi ngắt key để kích hoạt Fallback) → Bấm thêm nguyên liệu thiếu vào danh sách mua.
   - **Luồng 3:** Lập thực đơn tuần → Tạo danh sách mua nguyên liệu thiếu → Đánh dấu **"Đã nấu"** → Xác nhận trừ tồn kho.

## 2. Bộ Test Case chính

| Mã TC | Chức năng | Đầu vào / Thao tác | Loại ca | Kết quả mong đợi | Trạng thái |
|---|---|---|:---:|---|:---:|
| `TC-UNIT-01` | Đổi đơn vị | `0.5 kg` → `g` | Hợp lệ | `500` | PASS (auto) |
| `TC-UNIT-02` | Đổi đơn vị | `2 qua` → `kg` | Ngoại lệ | Ném lỗi không tương thích | PASS (auto) |
| `TC-AI-01` | Parse JSON AI | JSON bọc ```` ```json ```` | Biên | Parse sạch mảng món ăn | PASS (auto) |
| `TC-AI-02` | Đối chiếu kho | Món cần `0.3 kg` cà chua, kho có `400 g` (còn 1 ngày) | Hợp lệ | Gắn cờ `usesExpiringItems`, đánh dấu đủ | PASS (auto) |
| `TC-AI-03` | Lọc dị ứng | Dị ứng `hải sản`, có món `Tôm rim tỏi` | Ngoại lệ | Loại bỏ hoàn toàn món chứa dị ứng | PASS (auto) |
| `TC-AI-04` | Fallback AI | Primary strategy ném `GEMINI_TIMEOUT` | Ngoại lệ | Chuyển sang `fallback_rule_based`, trả banner rõ ràng | PASS (auto) |
| `TC-AUTH-01` | RBAC Admin | Tài khoản `member` gọi `/api/admin/metrics` | Ngoại lệ | HTTP `403 Forbidden` | Đã kiểm mã nguồn |
| `TC-FRIDGE-01` | Trừ tồn kho | Kho có `200 g`, trừ `300 g` | Biên | HTTP `400 INSUFFICIENT_QUANTITY`, giữ nguyên kho | Đã kiểm mã nguồn |

## 3. Kết quả chạy kiểm thử tự động

- Lệnh: `bun test`
- Kết quả: **9 pass, 0 fail** (1 file `tests/core.test.ts`).
- TypeScript strict check (`bun run typecheck`): **0 lỗi**.
