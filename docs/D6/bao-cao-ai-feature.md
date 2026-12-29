# D6 — AI Feature Report: Gợi ý món ăn thông minh

## 1. Xác định bài toán
- **Bài toán:** Đề xuất món ăn thực tế từ nguyên liệu hiện có trong tủ lạnh, ưu tiên giải quyết thực phẩm sắp hết hạn (≤ 3 ngày) và tuân thủ ràng buộc khẩu vị/dị ứng của hộ gia đình.
- **Đầu vào:** Danh sách thực phẩm còn hạn (tên chuẩn hóa, số lượng, đơn vị, số ngày còn lại), khẩu phần, thời gian nấu tối đa, khẩu vị ưu tiên, danh sách **dị ứng cứng**.
- **Đầu ra:** Mảng công thức cấu trúc chuẩn (tên, mô tả, thời gian, khẩu phần, các bước làm) kèm phân tách rõ **`availableIngredients`** (đang có), **`missingIngredients`** (cần mua thêm) và **`usesExpiringItems`**.
- **Giá trị nghiệp vụ:** Giảm lãng phí thực phẩm, tiết kiệm thời gian nghĩ thực đơn hàng ngày và liên kết trực tiếp sang luồng mua sắm / trừ kho.

## 2. Cách tiếp cận & Kiến trúc (Hybrid)
Áp dụng hướng **Hybrid (Luật nghiệp vụ + LLM)** được bao bọc sau `MealRecommendationFacade` (`src/services/ai/facade.ts`):
- **Primary Strategy (`GeminiStrategy`):** Gọi Google Gemini API (`responseMimeType: "application/json"`, timeout 10s, temperature 0.4).
- **Post-Processing (`RecommendationPostProcessor`):**
  1. Kiểm tra schema nghiêm ngặt bằng **Zod** (chống JSON lỗi/thiếu trường).
  2. Đối chiếu trực tiếp từng nguyên liệu với dữ liệu thật trong PostgreSQL (kèm quy đổi đơn vị `kg <-> g`, `l <-> ml`) để tránh LLM "bịa" trạng thái đang có.
  3. Lọc **dị ứng cứng** ở cả tiêu đề, nhãn dị ứng và danh sách nguyên liệu.
- **Fallback Strategy (`RuleBasedFallbackStrategy`):** Khi không có API key, timeout, hết quota hoặc JSON hỏng, hệ thống tự động so khớp tồn kho với kho công thức trong PostgreSQL và xếp hạng ưu tiên đồ sắp hết hạn.

## 3. Dữ liệu & Xử lý nhiễu
- Nguồn dữ liệu: Dữ liệu tủ lạnh & hồ sơ người dùng do hộ gia đình nhập, kết hợp kho danh mục chuẩn (`food_categories`, `units`, `ingredients`, `recipes`) được nạp qua `src/db/seed.ts`.
- Xử lý thiếu/nhiễu: Chuẩn hóa tiếng Việt không dấu (`normalizeText`), hỗ trợ quy đổi đơn vị cùng chiều, và loại bỏ các lô thực phẩm đã hết hạn (`daysLeft < 0`) khỏi đầu vào AI.

## 4. Đánh giá chất lượng
- **Kiểm thử tự động (`tests/core.test.ts`):** Đã kiểm chứng tự động 4 ca cốt lõi (parse JSON bọc markdown, khớp nguyên liệu kèm đổi đơn vị, lọc dị ứng cứng, fallback khi primary strategy lỗi).
- **Khung đánh giá định tính (khi demo với Gemini key thật):**
  1. **Khả thi:** Món nấu được với dụng cụ gia đình, thời gian sát giới hạn.
  2. **Tuân thủ ràng buộc:** Không chứa nguyên liệu nằm trong danh sách dị ứng.
  3. **Giảm lãng phí:** Ưu tiên dùng ít nhất 1 nguyên liệu `isExpiringSoon = true`.
  4. **Bám sát tồn kho:** Nguyên liệu `availableIngredients` khớp chính xác với kho thực tế.

## 5. Đạo đức, Quyền riêng tư & Human-in-the-loop
- Chỉ gửi danh sách nguyên liệu và sở thích/dị ứng ẩn danh tới Gemini API (**không gửi email, tên thật, hay dữ liệu định danh cá nhân**).
- Luôn hiển thị cảnh báo (disclaimer) rằng gợi ý chỉ mang tính tham khảo, đặc biệt với dị ứng thực phẩm.
- Mọi thao tác thay đổi dữ liệu (thêm thực đơn, tạo danh sách mua, trừ kho) đều có bước xác nhận của người dùng (**Human-in-the-loop**).

## 6. Chi phí & Độ trễ
- Caching kết quả trong bảng `ai_recommendation_cache` theo mã băm SHA-256 `(tồn kho + ràng buộc)` với TTL 20 phút.
- Ghi log `source` (`gemini` / `cache` / `fallback_rule_based`), độ trễ (`latency_ms`) và mã lỗi vào bảng `ai_call_logs` để quản trị viên giám sát tại `/admin`.
