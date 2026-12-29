# D6 — Báo cáo tổng hợp cuối kỳ: Hệ thống Đi Chợ Tiện Lợi

## 1. Tóm tắt điều hành
**Đi Chợ Tiện Lợi** là ứng dụng web fullstack hỗ trợ gia đình lập danh sách mua sắm, quản lý hạn dùng thực phẩm trong tủ lạnh (cảnh báo ≤ 3 ngày), lên kế hoạch bữa ăn tuần, thống kê mua sắm/tiêu thụ/lãng phí và **gợi ý món ăn bằng provider AI cấu hình theo hộ** (Gemini mặc định hoặc BYOK Gemini/OpenAI-compatible), kèm hậu xử lý an toàn và fallback rule-based.

## 2. Tổng hợp Deliverables (D1–D5)
- **D1 — Đặc tả yêu cầu & phân tích:**
  - [Tổng quan dự án](../D1/00-tong-quan-du-an.md)
  - [Khảo sát hệ thống tương tự](../D1/01-khao-sat-he-thong-tuong-tu.md)
  - [Đặc tả yêu cầu (SRS)](../D1/02-dac-ta-yeu-cau-srs.md)
  - [Mô hình Use Case](../D1/03-mo-hinh-use-case.md)
  - [Product Backlog](../D1/04-product-backlog.md)
- **D2 — Thiết kế hệ thống:**
  - [Kiến trúc phần mềm](../D2/01-kien-truc-phan-mem.md)
  - [Thiết kế CSDL 3NF](../D2/02-thiet-ke-co-so-du-lieu.md)
  - [Thiết kế chi tiết UML](../D2/03-thiet-ke-chi-tiet-uml.md)
  - [Đặc tả API](../D2/04-dac-ta-api.md)
  - [Mẫu thiết kế & SOLID](../D2/05-mau-thiet-ke-va-solid.md)
  - [Thiết kế giao diện & luồng](../D2/06-thiet-ke-giao-dien-va-luong.md)
- **D3 — Xây dựng phần mềm:**
  - Tech stack: Next.js 16 (App Router, Turbopack), React 19, TypeScript strict, Tailwind CSS v4, `@base-ui/react`, Drizzle ORM 0.45 + PostgreSQL 16, Zod v4, `@google/genai` v3, Recharts 3.
  - Đầy đủ luồng cốt lõi: Đăng nhập/RBAC, Nhóm gia đình (`activeHouseholdId`), Mua sắm (riêng tư/chia sẻ, phân công `assignedTo`, sửa danh sách/mặt hàng, chuyển vào tủ lạnh), Tủ lạnh (cảnh báo ≤ 3 ngày, `consume`/`waste`/`adjust`), Công thức (CRUD + nhãn dị ứng + hiện món chờ duyệt cho người tạo + yêu thích), Thực đơn ngày/tuần (đề xuất từ tủ lạnh, tính nguyên liệu thiếu đúng danh mục, sửa bữa ăn, nấu xong tự trừ kho FIFO), Gợi ý AI (kèm rate limit), Báo cáo (theo danh mục + xu hướng thời gian), Quản trị (tài khoản, danh mục, đơn vị tính, quy tắc quy đổi, duyệt công thức, hiệu suất & log lỗi AI).
- **D4 — Kiểm thử:** Xem [test-plan-va-ket-qua.md](../D4/test-plan-va-ket-qua.md) (gồm bộ test case, unit test, E2E integration test và bug log `BUG-01`–`BUG-06`).
- **D5 — Tài liệu vận hành:** Xem [README.md](../../README.md), [.env.example](../../.env.example), và [huong-dan-su-dung.md](../D5/huong-dan-su-dung.md).

## 3. Tính năng AI (AI Feature Report)
Xem chi tiết đầy đủ tại [bao-cao-ai-feature.md](./bao-cao-ai-feature.md):
- Kiến trúc Hybrid: owner chọn Gemini của ứng dụng hoặc một provider custom trong danh sách (`GeminiStrategy`, `OpenAICompatibleStrategy`) + `RecommendationPostProcessor` (Zod v4, đối chiếu kho thực tế, quy đổi đơn vị, lọc dị ứng cứng) + `RuleBasedFallbackStrategy`.
- Caching SHA-256 (TTL 20 phút) và logging `ai_call_logs` không chứa PII.
- Human-in-the-loop: mọi thay đổi tồn kho/thực đơn/danh sách mua đều cần người dùng xác nhận.

## 4. Đánh giá kết quả & Bài học kinh nghiệm
- **Điểm đạt được:** Kiến trúc phân lớp rõ ràng, giữ invariant tồn kho bằng transaction, hỗ trợ BYOK provider theo hộ với mã hóa API key và failover, đồng bộ mua sắm real-time qua SSE (fallback polling 15 giây), báo cáo quy đổi khối lượng/thể tích, có `Dockerfile` sẵn sàng triển khai container.
- **Hạn chế & hướng phát triển:**
  - Phần AI bonus chưa triển khai: OCR/vision hóa đơn và dự đoán mức tiêu thụ.
  - Event bus SSE và rate limiter hiện chạy in-memory (phù hợp demo single-instance; có thể nâng lên Redis khi scale ngang).

## 5. Báo cáo đóng góp cá nhân (đối chiếu Git)
Dự án được thực hiện bởi **01 thành viên (Solo Developer)**, khớp với phạm vi tại [00-tong-quan-du-an.md](../D1/00-tong-quan-du-an.md) và dữ liệu `git shortlog -sn HEAD`:

| Thành viên | Vai trò | Hạng mục phụ trách | Nhánh Git | Tự đánh giá |
|---|---|---|---|---|
| `pumi` (Solo Developer) | Fullstack / AI / QA / Docs | Toàn bộ D1–D6: đặc tả & thiết kế hệ thống, CSDL 3NF, REST API, UI responsive, tích hợp Gemini AI & Fallback, kiểm thử tự động & tài liệu | `main`, `feat/audit-and-completion` | Hoàn thành đầy đủ phạm vi MVP bắt buộc theo đề bài |
