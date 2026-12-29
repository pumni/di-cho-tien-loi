# D1.0 — Tổng quan dự án: Hệ thống Đi Chợ Tiện Lợi

> **Môn học:** Thiết kế và Xây dựng phần mềm (20261)  
> **Đề tài:** Hệ thống đi chợ tiện lợi (Smart Grocery, Fridge & Meal Planning)  
> **Quy mô:** 01 thành viên (Solo Developer)  
> **Giai đoạn hiện tại:** D1 — Đặc tả yêu cầu & Phân tích

## 1. Mục tiêu sản phẩm

Xây dựng ứng dụng web giúp người dùng và hộ gia đình:
1. Lập và chia sẻ **danh sách mua sắm** theo ngày/tuần.
2. Quản lý **kho thực phẩm trong tủ lạnh**, theo dõi hạn dùng và cảnh báo trước **3 ngày**.
3. Lên **kế hoạch bữa ăn** (thực đơn ngày/tuần) và tự động tạo danh sách mua sắm cho nguyên liệu còn thiếu.
4. Nhận **gợi ý món ăn thông minh bằng AI** bám sát nguyên liệu thực có trong tủ lạnh, ưu tiên đồ sắp hết hạn và tuân thủ ràng buộc khẩu vị/dị ứng.
5. Theo dõi **thống kê mua sắm, tiêu thụ và lãng phí** thực phẩm do hết hạn.

## 2. Quyết định kỹ thuật đã chốt

| Hạng mục | Lựa chọn |
|---|---|
| Nền tảng | Web App (responsive, hỗ trợ desktop & mobile) |
| Framework | **Next.js (App Router)** + **TypeScript** |
| Runtime & Package Manager | **Bun** |
| UI & Styling | **Tailwind CSS** + **shadcn/ui (Base UI)** |
| Cơ sở dữ liệu | **PostgreSQL** (ORM: Drizzle ORM — chốt chi tiết ở D2) |
| Tích hợp AI | Gemini mặc định + provider BYOK cấp hộ (Gemini/OpenAI-compatible) + Rule-based Fallback |
| Phạm vi | **MVP bắt buộc** (chưa triển khai các tính năng bonus) |

## 3. Bộ tài liệu D1

- [01-khao-sat-he-thong-tuong-tu.md](./01-khao-sat-he-thong-tuong-tu.md) — Khảo sát 3 hệ thống tương tự và định vị giải pháp.
- [02-dac-ta-yeu-cau-srs.md](./02-dac-ta-yeu-cau-srs.md) — Đặc tả yêu cầu chức năng (FR) & phi chức năng (NFR) kèm mã và mức ưu tiên MoSCoW.
- [03-mo-hinh-use-case.md](./03-mo-hinh-use-case.md) — Sơ đồ Use Case tổng thể và đặc tả chi tiết (gồm UC gợi ý món ăn AI).
- [04-product-backlog.md](./04-product-backlog.md) — Product Backlog gồm User Stories, Acceptance Criteria và thứ tự triển khai.

## 4. Tài liệu tham chiếu

- Đề bài gốc: [Topics-TK và XD phần mềm-20261.md](../../Topics-TK%20v%C3%A0%20XD%20ph%E1%BA%A7n%20m%E1%BB%81m-20261.md)
