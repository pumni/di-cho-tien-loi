# D6 — AI Feature Report: Gợi ý món ăn thông minh

## 1. Xác định bài toán
- **Bài toán:** Đề xuất món ăn thực tế từ nguyên liệu hiện có trong tủ lạnh, ưu tiên giải quyết thực phẩm sắp hết hạn (≤ 3 ngày) và tuân thủ ràng buộc khẩu vị/dị ứng của hộ gia đình.
- **Đầu vào:** Danh sách thực phẩm còn hạn (tên chuẩn hóa, số lượng, đơn vị, số ngày còn lại), khẩu phần, thời gian nấu tối đa, khẩu vị ưu tiên, danh sách **dị ứng cứng**.
- **Đầu ra:** Mảng công thức cấu trúc chuẩn (tên, mô tả, thời gian, khẩu phần, các bước làm) kèm phân tách rõ **`availableIngredients`** (đang có), **`missingIngredients`** (cần mua thêm) và **`usesExpiringItems`**.
- **Giá trị nghiệp vụ:** Giảm lãng phí thực phẩm, tiết kiệm thời gian nghĩ thực đơn hàng ngày và liên kết trực tiếp sang luồng mua sắm / trừ kho.

## 2. Cách tiếp cận & Kiến trúc (Hybrid)
Áp dụng hướng **Hybrid (Luật nghiệp vụ + LLM)** được bao bọc sau `MealRecommendationFacade` (`src/services/ai/facade.ts`):
- **Provider selection:** Gemini của ứng dụng là mặc định. Chủ hộ có thể lưu nhiều provider custom, chọn một provider đang dùng và quản lý từng cấu hình bằng modal tại `/settings`.
- **Provider adapters:** `GeminiStrategy` dùng Google Gemini API (`@google/genai` v3, JSON schema, timeout mặc định 15s, temperature 0.4); `OpenAICompatibleStrategy` dùng chat-completions JSON mode và endpoint do chủ hộ khai báo.
- **Credentials & outbound safety:** API key mã hóa AES-256-GCM trước khi lưu; envelope có phiên bản khóa để hỗ trợ xoay khóa. Endpoint HTTPS được kiểm tra SSRF, ghim IP đã xác thực khi kết nối, chặn redirect và giới hạn timeout/kích thước phản hồi.
- **Fallback:** Facade chỉ gọi provider đang chọn; khi provider đó lỗi hoặc hết hạn mức, chuyển sang `RuleBasedFallbackStrategy`, có ngân sách thời gian tổng.
- **Post-Processing (`RecommendationPostProcessor`):**
  1. Kiểm tra schema nghiêm ngặt bằng **Zod v4** (chống JSON lỗi/thiếu trường).
  2. Đối chiếu trực tiếp từng nguyên liệu với dữ liệu thật trong PostgreSQL (kèm quy đổi đơn vị `kg <-> g`, `l <-> ml`) để tránh LLM "bịa" trạng thái đang có.
  3. Lọc **dị ứng cứng** ở cả tiêu đề, nhãn dị ứng và danh sách nguyên liệu.
- **Fallback Strategy (`RuleBasedFallbackStrategy`):** Khi không có API key, timeout, hết quota hoặc JSON hỏng, hệ thống tự động so khớp tồn kho với kho công thức trong PostgreSQL và xếp hạng ưu tiên đồ sắp hết hạn.

## 3. Dữ liệu & Xử lý nhiễu
- Nguồn dữ liệu: Dữ liệu tủ lạnh & hồ sơ người dùng do hộ gia đình nhập, kết hợp kho danh mục chuẩn (`food_categories`, `units`, `ingredients`, `recipes`) được nạp qua `src/db/seed.ts`.
- Xử lý thiếu/nhiễu: Chuẩn hóa tiếng Việt không dấu (`normalizeText`), hỗ trợ quy đổi đơn vị cùng chiều, và loại bỏ các lô thực phẩm đã hết hạn (`daysLeft < 0`) khỏi đầu vào AI.

## 4. Kết quả thực nghiệm & Đánh giá chất lượng

### 4.1. Thử nghiệm trực tiếp với `gemini-3.5-flash-lite`
- **Đầu vào mẫu:** Cà chua (`400 g`, còn 1 ngày — *sắp hết hạn*), Trứng gà (`6 quả`, còn 7 ngày), Thịt heo xay (`300 g`, còn 2 ngày — *sắp hết hạn*). Khẩu phần: 3, tối đa 35 phút, ẩm thực Việt Nam, dị ứng: `đậu phộng, hải sản`.
- **Thời gian phản hồi:** **`3,915 ms`** (~3.9s), trả về **3 món** đúng JSON schema:
  1. *Thịt heo xay sốt cà chua*
  2. *Canh trứng cà chua thịt băm*
  3. *Trứng chiên thịt băm sốt cà chua*
- **Đánh giá định tính theo 4 tiêu chí:**
  - **Khả thi:** Cả 3 món đều là món cơm gia đình Việt quen thuộc, nấu trong 15–35 phút.
  - **Tuân thủ ràng buộc dị ứng:** Không xuất hiện đậu phộng hay hải sản ở bất kỳ món nào.
  - **Giảm lãng phí:** Cả 3 món đều tận dụng tối đa 2 nguyên liệu sắp hết hạn (*Cà chua*, *Thịt heo xay*).
  - **Bám sát tồn kho:** Hậu xử lý tự đối chiếu lại với DB để tách chính xác nguyên liệu đang có / cần bổ sung.

### 4.2. Kiểm thử tự động (`tests/core.test.ts` & `tests/integration.test.ts`)
- Parse JSON bọc markdown fence: **PASS**
- Đối chiếu nguyên liệu kèm đổi đơn vị (`kg <-> g`): **PASS**
- Lọc dị ứng cứng (`hải sản`): **PASS**
- Fallback sang `RuleBasedFallbackStrategy` khi provider đang chọn lỗi/timeout: **PASS**

## 5. Đạo đức, Quyền riêng tư & Human-in-the-loop
- Chỉ gửi tồn kho, ràng buộc bữa ăn và dị ứng tới provider được hộ cấu hình (**không gửi email hoặc tên thật**); thành viên được xem trước provider nhận dữ liệu.
- Luôn hiển thị cảnh báo (disclaimer) rằng gợi ý chỉ mang tính tham khảo, đặc biệt với dị ứng thực phẩm.
- Mọi thao tác thay đổi dữ liệu (thêm thực đơn, tạo danh sách mua, trừ kho) đều có bước xác nhận của người dùng (**Human-in-the-loop**).

## 6. Chi phí & Độ trễ
- Lựa chọn model nhẹ **`gemini-3.5-flash-lite`** để tối ưu chi phí và tốc độ phản hồi (~3.9s cho cold call).
- Caching kết quả trong bảng `ai_recommendation_cache` theo mã băm SHA-256 `(tồn kho + ràng buộc + provider/model + prompt/schema version)` với TTL 20 phút.
- Ghi log `source` (`ai` / `cache` / `fallback_rule_based`), `providerKind`, model, độ trễ (`latency_ms`) và mã lỗi nội bộ vào `ai_call_logs` để quản trị viên giám sát tại `/admin`.
