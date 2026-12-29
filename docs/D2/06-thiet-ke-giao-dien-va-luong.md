# D2.6 — Thiết kế giao diện & Luồng người dùng

## 1. Hệ thống thiết kế UI
- **Styling:** Tailwind CSS (responsive từ `375px` mobile đến `1440px` desktop).
- **Components:** `shadcn/ui` dùng **Base UI** primitives (`Dialog`, `Select`, `Tabs`, `Toast`, `Popover`, `Badge`, `Card`, `Table`, `Switch`, `Alert`).
- **Layout:**
  - **Desktop:** Sidebar trái cố định + Header trên (chuông thông báo hạn dùng, avatar, tên nhóm gia đình).
  - **Mobile:** Bottom Navigation Bar (Tổng quan, Mua sắm, Tủ lạnh, Thực đơn, AI Gợi ý).

---

## 2. Sơ đồ luồng người dùng chính (User Flow)

```mermaid
flowchart LR
    Login["Đăng nhập / Đăng ký"] --> Dash["Tổng quan (/dashboard)"]
    Dash --> Shop["Danh sách mua sắm (/shopping)"]
    Shop -->|"Tick đã mua → Chuyển kho"| Fridge["Tủ lạnh (/fridge)"]
    Fridge -->|"Cảnh báo ≤ 3 ngày"| AI["Gợi ý món ăn AI (/ai-suggest)"]
    AI -->|"Thêm vào thực đơn"| Meal["Thực đơn tuần (/meal-plan)"]
    AI -->|"Thêm đồ thiếu"| Shop
    Meal -->|"Tạo DS mua thiếu"| Shop
    Meal -->|"Đã nấu → Trừ kho"| Fridge
    Fridge -->|"Tiêu thụ / Lãng phí"| Rep["Báo cáo (/reports)"]
```

---

## 3. Danh sách trang (Next.js Routes)

| Route | Vai trò | Mục đích |
|---|---|---|
| `/login`, `/register` | Public | Đăng nhập, đăng ký tài khoản |
| `/dashboard` | Owner, Member | Tổng quan: cảnh báo hết hạn, tiến độ mua sắm, bữa ăn hôm nay, lối tắt gợi ý AI |
| `/shopping` | Owner, Member | Master-detail danh sách mua sắm theo danh mục, chia sẻ nhóm, phân công người mua, tick đã mua, chuyển vào tủ lạnh |
| `/fridge` | Owner, Member | Quản lý tồn kho, tìm kiếm/lọc (tên, danh mục, vị trí, hạn dùng), gợi ý bảo quản, sửa/xóa nhầm, ghi nhận dùng (có quy đổi đơn vị) / bỏ đi |
| `/recipes` | Owner, Member | Kho công thức, tìm theo nguyên liệu có sẵn, yêu thích, xem chi tiết bằng `Sheet`, CRUD & duyệt công thức |
| `/meal-plan` | Owner, Member | Lịch thực đơn ngày/tuần, tính nguyên liệu thiếu, đánh dấu đã nấu |
| `/ai-suggest` | Owner, Member | Xem provider sẽ nhận dữ liệu, cấu hình ràng buộc & nhận gợi ý AI (kèm trạng thái provider / cache / fallback) |
| `/reports` | Owner, Member | Biểu đồ đã mua, tiêu thụ, lãng phí (Recharts) |
| `/family` & `/settings` | Owner, Member | Quản lý thành viên/mã mời, hồ sơ khẩu vị & dị ứng; chủ hộ cấu hình provider AI BYOK |
| `/admin` | Admin | Quản lý user, danh mục chuẩn, đơn vị quy đổi, công thức nền, metrics AI |

---

## 4. Wireframe các màn hình trọng tâm

### 4.1. Màn hình Tổng quan (`/dashboard`)
```text
+-------------------------------------------------------------------+
| [Logo] Đi Chợ Tiện Lợi      [Nhóm: Gia đình A]   [🔔 3] [Avatar]  |
+--------------+----------------------------------------------------+
| > Tổng quan  |  Chào buổi chiều, Minh!       [+ Gợi ý món ăn AI]  |
|   Mua sắm    |  +--------------+ +--------------+ +-------------+ |
|   Tủ lạnh    |  | Sắp hết hạn  | | Cần mua      | | Đã tiết kiệm| |
|   Thực đơn   |  |   3 món ⚠️   | |  7 mặt hàng  | |   12 món    | |
|   Công thức  |  +--------------+ +--------------+ +-------------+ |
|   Gợi ý AI   |  [Cảnh báo sắp hết hạn ≤ 3 ngày]                   |
|   Báo cáo    |  - Cà chua (400g) · Còn 1 ngày   [Dùng với AI]     |
|   Gia đình   |  - Sữa tươi (500ml) · Còn 2 ngày [Ghi nhận dùng]   |
|   Cài đặt    |                                                    |
|              |  [Thực đơn hôm nay]          [Danh sách mua gần]   |
|              |  Trưa: Trứng chiên cà chua   ☑ Thịt heo · 500g     |
|              |  Tối: Canh cải thịt băm      ☐ Hành lá · 1 bó      |
+--------------+----------------------------------------------------+
```

### 4.2. Màn hình Gợi ý món ăn AI (`/ai-suggest`)
```text
+-------------------------------------------------------------------+
| Gợi ý món ăn thông minh                                           |
| +---------------------------------------------------------------+ |
| | [Ưu tiên đồ sắp hết hạn: BẬT] [Khẩu phần: 3] [Tối đa: 35p]    | |
| | Dị ứng (từ hồ sơ): [hải sản x] [+ Thêm]                       | |
| | [✨ Gợi ý món ăn]   [↻ Gợi ý mới (bỏ cache)]                  | |
| +---------------------------------------------------------------+ |
| Banner: (chỉ hiện khi fallback)                                   |
| "ℹ️ Dịch vụ AI tạm không khả dụng — hiển thị gợi ý từ công thức"  |
|                                                                   |
| +-----------------------------+  +------------------------------+ |
| | Trứng chiên cà chua  (15p)  |  | Canh bí đỏ thịt băm   (25p) | |
| | Ưu tiên: Cà chua (hết hạn   |  |                              | |
| |          trong 1 ngày)      |  |                              | |
| | Đang có: Cà chua, Trứng gà  |  | Đang có: Thịt băm            | |
| | Cần mua: Hành lá (1 bó)     |  | Cần mua: Bí đỏ (300g)        | |
| | [Thêm thực đơn][Mua thiếu]  |  | [Thêm thực đơn][Mua thiếu]   | |
| +-----------------------------+  +------------------------------+ |
| ⚠️ Gợi ý mang tính tham khảo; vui lòng kiểm tra thành phần dị ứng |
+-------------------------------------------------------------------+
```
