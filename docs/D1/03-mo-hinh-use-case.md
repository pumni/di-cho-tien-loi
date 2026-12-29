# D1.3 — Mô hình Use Case & Đặc tả chi tiết

## 1. Sơ đồ Use Case tổng thể

```mermaid
flowchart LR
    Owner(["👤 Người nội trợ (Owner)"])
    Member(["👤 Thành viên gia đình (Member)"])
    Admin(["👤 Quản trị viên (Admin)"])
    Gemini(["🤖 Gemini AI Service"])

    subgraph SYS["Hệ thống Đi Chợ Tiện Lợi"]
        UC_Auth(["UC01: Đăng ký / Đăng nhập & Hồ sơ ăn uống"])
        UC_Fam(["UC02: Quản lý nhóm gia đình & Mời thành viên"])
        UC_Shop(["UC03: Quản lý danh sách mua sắm & Chia sẻ"])
        UC_Buy(["UC04: Đánh dấu đã mua & Nhập kho tủ lạnh"])
        UC_Fridge(["UC05: Quản lý thực phẩm tủ lạnh & Tìm kiếm"])
        UC_Alert(["UC06: Xem cảnh báo sắp hết hạn (≤ 3 ngày)"])
        UC_Use(["UC07: Ghi nhận tiêu thụ / lãng phí"])
        UC_Meal(["UC08: Lên kế hoạch bữa ăn & Tạo DS thiếu"])
        UC_Recipe(["UC09: Tìm kiếm & Lưu công thức yêu thích"])
        UC_AI(["UC10: Gợi ý món ăn thông minh (AI)"])
        UC_Report(["UC11: Xem báo cáo mua sắm, tiêu thụ & lãng phí"])
        UC_AdminUser(["UC12: Quản lý tài khoản người dùng"])
        UC_AdminCat(["UC13: Quản lý danh mục, đơn vị & công thức nền"])
        UC_AdminMod(["UC14: Kiểm duyệt nội dung & Xem vận hành"])
    end

    Owner --> UC_Auth
    Owner --> UC_Fam
    Owner --> UC_Shop
    Owner --> UC_Buy
    Owner --> UC_Fridge
    Owner --> UC_Alert
    Owner --> UC_Use
    Owner --> UC_Meal
    Owner --> UC_Recipe
    Owner --> UC_AI
    Owner --> UC_Report

    Member --> UC_Auth
    Member --> UC_Shop
    Member --> UC_Buy
    Member --> UC_Fridge
    Member --> UC_Alert
    Member --> UC_Use
    Member --> UC_Meal
    Member --> UC_Recipe
    Member --> UC_AI
    Member --> UC_Report

    Admin --> UC_Auth
    Admin --> UC_AdminUser
    Admin --> UC_AdminCat
    Admin --> UC_AdminMod

    UC_AI -.->|"gọi API / fallback"| Gemini
```

---

## 2. Đặc tả chi tiết các Use Case trọng tâm

### UC03 & UC04 — Quản lý danh sách mua sắm & Chuyển vào tủ lạnh
- **Actor chính:** Người nội trợ (`owner`), Thành viên gia đình (`member`).
- **Liên kết FR:** `FR-SHOP-01` → `FR-SHOP-06`.
- **Tiền điều kiện:** Người dùng đã đăng nhập và thuộc một nhóm gia đình.
- **Hậu điều kiện:** Danh sách được lưu trong DB; các mặt hàng đã mua được chuyển thành bản ghi kho tủ lạnh trong cùng một transaction.

**Luồng chính:**
1. Người dùng tạo danh sách mua sắm mới (chọn loại: theo ngày hoặc theo tuần, đặt tên/khoảng thời gian).
2. Người dùng thêm các mặt hàng (chọn hoặc nhập tên, số lượng, đơn vị tính, danh mục); hệ thống hiển thị gom nhóm theo danh mục.
3. Nếu danh sách được bật chia sẻ nhóm, mọi thành viên trong gia đình đều nhìn thấy.
4. Khi đi chợ, người dùng tick từng mặt hàng sang trạng thái `đã mua`.
5. Người dùng bấm **"Chuyển đồ đã mua vào tủ lạnh"**.
6. Hệ thống hiển thị hộp thoại xác nhận cho phép bổ sung nhanh ngày hết hạn dự kiến và vị trí lưu trữ (`ngăn mát` / `ngăn đông` / `kệ khô`) cho từng mục.
7. Người dùng xác nhận; hệ thống mở DB transaction:
   - Tạo bản ghi thực phẩm tương ứng trong tủ lạnh.
   - Đánh dấu mặt hàng trong danh sách là đã nhập kho.
   - Ghi nhận lịch sử mua sắm phục vụ báo cáo.

**Luồng phụ:**
- **4a.** Thành viên khác vừa cập nhật trạng thái mặt hàng trên thiết bị khác → giao diện tự đồng bộ lại (auto-refresh) để hiển thị trạng thái mới nhất.
- **6a.** Mặt hàng đã có cùng tên, cùng đơn vị, cùng ngày hết hạn trong tủ lạnh → hệ thống cho phép gộp số lượng hoặc tạo lô mới.

**Ngoại lệ:**
- **2e.** Số lượng nhập `≤ 0` hoặc thiếu tên/đơn vị → hệ thống báo lỗi validation, không lưu.
- **7e.** Lỗi ghi DB khi chuyển vào tủ lạnh → transaction rollback toàn bộ, không làm mất trạng thái `đã mua` của danh sách, hiển thị thông báo thử lại.

---

### UC05, UC06 & UC07 — Quản lý tủ lạnh, Cảnh báo hết hạn & Trừ tồn kho
- **Actor chính:** `owner`, `member`.
- **Liên kết FR:** `FR-FRIDGE-01` → `FR-FRIDGE-06`.
- **Tiền điều kiện:** Người dùng đã đăng nhập và thuộc nhóm gia đình.
- **Hậu điều kiện:** Tồn kho chính xác; lịch sử tiêu thụ/lãng phí được ghi nhận phục vụ báo cáo.

**Luồng chính:**
1. Người dùng mở trang **Tủ lạnh**; hệ thống hiển thị danh sách thực phẩm kèm nhãn trạng thái (`còn hạn`, `sắp hết hạn ≤ 3 ngày`, `đã hết hạn`) và gợi ý cách bảo quản theo danh mục.
2. Hệ thống tự động tạo/hiển thị thông báo nhắc nhở cho các mục còn ≤ 3 ngày hết hạn.
3. Người dùng tìm kiếm theo tên hoặc lọc theo danh mục / vị trí lưu trữ / trạng thái hạn dùng.
4. Khi sử dụng thực phẩm, người dùng bấm **"Ghi nhận đã dùng"**, nhập số lượng (và đơn vị tính hợp lệ).
5. Hệ thống kiểm tra tồn kho (quy đổi đơn vị nếu cùng nhóm đo lường) và trừ số lượng trong transaction, đồng thời lưu bản ghi lịch sử tiêu thụ.

**Luồng phụ:**
- **5a.** Số lượng sau khi trừ bằng `0` → hệ thống đánh dấu lô thực phẩm là `đã dùng hết` (ẩn khỏi danh sách đang có nhưng giữ lịch sử thống kê).
- **4a.** Thực phẩm đã hết hạn/hỏng → người dùng chọn **"Đánh dấu lãng phí/hủy"**; hệ thống chuyển trạng thái sang `wasted` và ghi vào lịch sử lãng phí.

**Ngoại lệ:**
- **5e.** Số lượng sử dụng lớn hơn số lượng tồn kho → hệ thống từ chối và thông báo số lượng tối đa có thể trừ.
- **4e.** Đơn vị không cùng nhóm đo lường (vd: kho là `quả`, người dùng nhập `kg`) → yêu cầu chọn đúng đơn vị phù hợp.

---

### UC08 — Lên kế hoạch bữa ăn & Tạo danh sách mua sắm thiếu hụt
- **Actor chính:** `owner`, `member`.
- **Liên kết FR:** `FR-MEAL-01` → `FR-MEAL-06`.
- **Tiền điều kiện:** Người dùng đã đăng nhập và thuộc nhóm gia đình.
- **Hậu điều kiện:** Thực đơn được lưu; các nguyên liệu thiếu được tổng hợp thành danh sách mua sắm mới (hoặc thêm vào danh sách hiện có) sau khi người dùng xác nhận.

**Luồng chính:**
1. Người dùng chọn chế độ lập thực đơn theo **ngày** hoặc **tuần**.
2. Người dùng thêm món ăn vào các bữa (`sáng`/`trưa`/`tối`/`phụ`) từ kho công thức, món yêu thích hoặc từ gợi ý AI.
3. Hệ thống tổng hợp tất cả nguyên liệu cần dùng cho thực đơn và đối chiếu với tồn kho tủ lạnh hiện tại (có quy đổi đơn vị).
4. Hệ thống hiển thị danh sách nguyên liệu **còn thiếu** kèm số lượng cần mua thêm.
5. Người dùng xác nhận hoặc bỏ chọn bớt mặt hàng rồi bấm **"Tạo danh sách mua sắm"**.
6. Hệ thống sinh danh sách mua sắm tương ứng.

**Luồng phụ:**
- **2a.** Người dùng bấm **"Đã nấu"** cho một bữa ăn → hệ thống hiển thị lượng nguyên liệu sẽ trừ kho → người dùng xác nhận để trừ tồn kho.

**Ngoại lệ:**
- **4e.** Tủ lạnh đã đủ toàn bộ nguyên liệu → hệ thống thông báo không cần mua thêm.

---

### UC10 — Gợi ý món ăn thông minh bằng AI *(Use Case AI trọng tâm)*
- **Actor chính:** `owner`, `member`.
- **Actor phụ:** Gemini AI Service.
- **Liên kết FR:** `FR-AI-01` → `FR-AI-06`.
- **Tiền điều kiện:** Người dùng đã đăng nhập; tủ lạnh có ít nhất 01 thực phẩm còn dùng được (hoặc hệ thống vẫn gợi ý được với cảnh báo ít dữ liệu).
- **Hậu điều kiện:** Người dùng nhận được danh sách món ăn hợp lệ kèm phân loại rõ nguyên liệu `đang có` / `cần bổ sung`; không có dữ liệu kho/thực đơn nào bị thay đổi khi người dùng chưa xác nhận.

**Luồng chính:**
1. Người dùng mở tính năng **Gợi ý món ăn AI** và (tùy chọn) chỉnh ràng buộc: khẩu vị, dị ứng, thời gian nấu tối đa, số khẩu phần, mức độ ưu tiên đồ sắp hết hạn.
2. Người dùng bấm **"Gợi ý món ăn"**.
3. Hệ thống lấy danh sách thực phẩm còn hạn trong tủ lạnh (gắn cờ ưu tiên cho thực phẩm còn ≤ 3 ngày), chuẩn hóa tên & đơn vị, kèm ràng buộc dị ứng cứng từ hồ sơ.
4. Hệ thống kiểm tra cache theo chữ ký `(tồn kho + ràng buộc)`. Nếu cache còn hiệu lực → trả kết quả đã lưu (bước 8).
5. `MealRecommendationFacade` gọi **Gemini API** với prompt có kiểm soát và yêu cầu trả về **JSON theo schema cố định**.
6. Hệ thống **hậu xử lý** phản hồi AI:
   - Validate JSON bằng Zod.
   - Đối chiếu từng nguyên liệu trong công thức với kho thực phẩm thực tế trong DB để tự phân loại chính xác thành `availableIngredients` (đang có) và `missingIngredients` (cần bổ sung).
   - Chạy bộ lọc **dị ứng cứng**: loại bỏ món nào có thành phần trùng với danh sách dị ứng của người dùng/nhóm.
7. Lưu kết quả hợp lệ vào cache và ghi log thống kê lượt gọi AI (nguồn = `gemini`).
8. Hiển thị danh sách món gợi ý (kèm nhãn *"Dựa trên AI — vui lòng kiểm tra lại dị ứng nếu cần"*).
9. Người dùng có thể chọn 1 trong 3 hành động **Human-in-the-loop**:
   - **Thêm vào thực đơn** (chọn ngày & bữa).
   - **Thêm nguyên liệu thiếu vào danh sách mua sắm**.
   - **Chọn nấu & xác nhận trừ tồn kho**.

**Luồng phụ:**
- **1a.** Người dùng bấm **"Gợi ý mới (bỏ cache)"** → bỏ qua bước 4 và gọi mới Gemini API.
- **3a.** Tủ lạnh chưa có thực phẩm nào → hệ thống thông báo và gợi ý người dùng thêm thực phẩm hoặc xem công thức phổ biến.

**Ngoại lệ (Fallback bắt buộc):**
- **5e.** Gemini API lỗi mạng, timeout (> 10s), sai key hoặc hết quota → `MealRecommendationFacade` tự động chuyển sang **`RuleBasedFallbackStrategy`**: so khớp tồn kho với kho công thức trong PostgreSQL, xếp hạng theo tỷ lệ nguyên liệu khớp + số lượng đồ sắp hết hạn được tận dụng, lọc dị ứng cứng, ghi log (`source = fallback_rule_based`) và hiển thị kèm banner: *"Dịch vụ AI tạm thời không khả dụng — đang hiển thị gợi ý theo công thức sẵn có."*
- **6e.** JSON từ Gemini sai schema hoặc tất cả món đều bị lọc bỏ do dị ứng → tự động fallback sang `RuleBasedFallbackStrategy` như bước `5e`.

---

### UC12, UC13 & UC14 — Quản trị hệ thống
- **Actor chính:** Quản trị viên (`admin`).
- **Liên kết FR:** `FR-ADMIN-01` → `FR-ADMIN-05`.
- **Tiền điều kiện:** Đăng nhập bằng tài khoản có vai trò `admin`.
- **Luồng chính:**
  1. Admin truy cập khu vực `/admin`.
  2. Thực hiện quản lý tài khoản (khóa/mở khóa, đổi vai trò, xóa).
  3. Quản lý danh mục thực phẩm (tên, mô tả, gợi ý bảo quản), đơn vị tính, quy đổi đơn vị và công thức mẫu.
  4. Kiểm duyệt nội dung do người dùng tạo và xem bảng thống kê vận hành (số user, số lần gọi AI thành công / fallback).
- **Ngoại lệ:**
  - Người dùng không phải `admin` truy cập `/admin` hoặc gọi `/api/admin/**` → hệ thống trả HTTP `403 Forbidden`.
