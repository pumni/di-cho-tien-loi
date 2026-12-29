# D1.4 — Product Backlog (User Stories & Acceptance Criteria)

> Danh sách dưới đây dùng làm backlog chính thức cho solo developer, tương ứng với **GitHub Projects / Issues** khi bước sang D3. Mỗi User Story liên kết trực tiếp tới mã FR trong [02-dac-ta-yeu-cau-srs.md](./02-dac-ta-yeu-cau-srs.md).

## Quy ước
- **Ưu tiên (MoSCoW):** `M` (Must), `S` (Should), `C` (Could).
- **Story Points (SP):** thang Fibonacci đơn giản (`1`, `2`, `3`, `5`, `8`).

---

## Epic 1: Xác thực, Hồ sơ & Nhóm gia đình

| ID | User Story | FR | Ưu tiên | SP |
|---|---|---|:---:|:---:|
| `US-01` | Là người dùng mới, tôi muốn đăng ký và đăng nhập bằng email/mật khẩu để bảo vệ dữ liệu của gia đình mình. | `FR-AUTH-01`, `FR-AUTH-02`, `FR-AUTH-03` | M | 3 |
| `US-02` | Là chủ hộ (`owner`), tôi muốn tạo nhóm gia đình và tạo mã mời để các thành viên tham gia dùng chung dữ liệu. | `FR-FAM-01`, `FR-FAM-02`, `FR-FAM-03` | M | 3 |
| `US-03` | Là người dùng, tôi muốn khai báo khẩu vị và danh sách dị ứng thực phẩm để hệ thống cá nhân hóa gợi ý món ăn an toàn. | `FR-AUTH-04` | S | 2 |

**Acceptance Criteria mẫu:**
- `US-01`:
  - **Given** người dùng chưa có tài khoản, **When** đăng ký với email hợp lệ và mật khẩu ≥ 8 ký tự, **Then** mật khẩu được băm trước khi lưu DB và tài khoản mới đăng nhập được ngay.
  - **Given** người dùng có vai trò `member`, **When** gọi API `/api/admin/**`, **Then** hệ thống trả `403 Forbidden`.
- `US-02`:
  - **Given** `owner` tạo mã mời, **When** một user khác nhập mã hợp lệ, **Then** user đó được thêm vào nhóm với vai trò `member` và thấy dữ liệu mua sắm/tủ lạnh của nhóm.

---

## Epic 2: Danh sách mua sắm (`SHOP`)

| ID | User Story | FR | Ưu tiên | SP |
|---|---|---|:---:|:---:|
| `US-04` | Là người dùng, tôi muốn tạo danh sách mua sắm theo ngày/tuần và thêm mặt hàng được phân loại theo danh mục để đi chợ không bỏ sót. | `FR-SHOP-01`, `FR-SHOP-02`, `FR-SHOP-03` | M | 3 |
| `US-05` | Là thành viên gia đình, tôi muốn xem danh sách được chia sẻ và tick `đã mua` để cả nhà không mua trùng. | `FR-SHOP-04`, `FR-SHOP-05` | M | 3 |
| `US-06` | Là người nội trợ, tôi muốn chuyển các mặt hàng đã mua vào tủ lạnh chỉ với 1 lần xác nhận để không phải nhập lại thủ công. | `FR-SHOP-06` | M | 5 |
| `US-07` | Là chủ hộ, tôi muốn phân công thành viên mua từng mặt hàng để chia sẻ việc nhà. | `FR-SHOP-07` | C | 2 |

**Acceptance Criteria mẫu:**
- `US-05`:
  - **Given** danh sách được bật chia sẻ, **When** `member` tick một mục `đã mua`, **Then** trạng thái được lưu ngay trong PostgreSQL và hiển thị đồng bộ trên màn hình `owner` sau lần tự làm mới kế tiếp.
- `US-06`:
  - **Given** có ít nhất 1 mục `đã mua` chưa nhập kho, **When** xác nhận chuyển vào tủ lạnh kèm hạn dùng & vị trí, **Then** hệ thống tạo bản ghi tủ lạnh và ghi lịch sử mua trong cùng một transaction.

---

## Epic 3: Kho thực phẩm tủ lạnh (`FRIDGE`)

| ID | User Story | FR | Ưu tiên | SP |
|---|---|---|:---:|:---:|
| `US-08` | Là người dùng, tôi muốn thêm/sửa/xóa và tìm kiếm/lọc thực phẩm trong tủ lạnh theo tên, danh mục, vị trí, trạng thái hạn dùng. | `FR-FRIDGE-01`, `FR-FRIDGE-02` | M | 3 |
| `US-09` | Là người nội trợ, tôi muốn nhận cảnh báo các thực phẩm sắp hết hạn trong vòng 3 ngày và xem gợi ý bảo quản để tránh lãng phí. | `FR-FRIDGE-03`, `FR-FRIDGE-04` | M | 3 |
| `US-10` | Là người dùng, tôi muốn ghi nhận đã dùng một phần hoặc đánh dấu bỏ đi thực phẩm hết hạn để tồn kho luôn chính xác. | `FR-FRIDGE-05`, `FR-FRIDGE-06` | M | 3 |

**Acceptance Criteria mẫu:**
- `US-09`:
  - **Given** thực phẩm có `expiry_date` cách hôm nay ≤ 3 ngày và > 0, **When** người dùng mở trang Tổng quan/Tủ lạnh, **Then** mục đó được gắn nhãn cảnh báo "Sắp hết hạn" và xuất hiện trong danh sách thông báo.
- `US-10`:
  - **Given** kho có `500 g` thịt gà, **When** người dùng ghi nhận đã dùng `0.2 kg`, **Then** tồn kho còn `300 g` và có 1 bản ghi lịch sử tiêu thụ.
  - **Given** kho có `200 g`, **When** người dùng nhập sử dụng `300 g`, **Then** hệ thống từ chối và giữ nguyên tồn kho.

---

## Epic 4: Thực đơn & Công thức (`MEAL`)

| ID | User Story | FR | Ưu tiên | SP |
|---|---|---|:---:|:---:|
| `US-11` | Là người dùng, tôi muốn xem chi tiết công thức, tìm theo nguyên liệu sẵn có và đánh dấu yêu thích. | `FR-MEAL-02`, `FR-MEAL-03`, `FR-MEAL-04` | M | 3 |
| `US-12` | Là người nội trợ, tôi muốn lập kế hoạch bữa ăn theo ngày/tuần và đánh dấu "Đã nấu" để tự trừ nguyên liệu tủ lạnh. | `FR-MEAL-01`, `FR-MEAL-06` | M | 5 |
| `US-13` | Là người nội trợ, tôi muốn hệ thống so sánh thực đơn với tủ lạnh và tự tạo danh sách mua sắm cho phần nguyên liệu thiếu. | `FR-MEAL-05` | M | 3 |

**Acceptance Criteria mẫu:**
- `US-13`:
  - **Given** thực đơn cần `1 kg` cà chua và tủ lạnh đang có `400 g`, **When** bấm "Tạo danh sách mua nguyên liệu thiếu", **Then** bản xem trước đề xuất mua thêm `600 g` cà chua.

---

## Epic 5: Gợi ý món ăn AI (`AI`)

| ID | User Story | FR | Ưu tiên | SP |
|---|---|---|:---:|:---:|
| `US-14` | Là người dùng, tôi muốn nhận gợi ý món ăn từ AI dựa trên thực phẩm còn trong tủ lạnh (ưu tiên đồ sắp hết hạn) và ràng buộc khẩu vị/dị ứng, có phân tách nguyên liệu đang có & cần mua. | `FR-AI-01`, `FR-AI-02`, `FR-AI-03` | M | 8 |
| `US-15` | Là người dùng, tôi muốn xác nhận trước khi thêm món gợi ý AI vào thực đơn, tạo danh sách mua thiếu hoặc trừ kho. | `FR-AI-04` | M | 3 |
| `US-16` | Là người dùng, tôi vẫn muốn nhận gợi ý từ kho công thức khi provider đang chọn lỗi hoặc hết quota. | `FR-AI-05`, `FR-AI-06` | M | 5 |
| `US-16a` | Là chủ hộ, tôi muốn lưu nhiều provider custom, chọn provider đang dùng, và quản lý cấu hình trong modal; thành viên biết provider nào nhận dữ liệu gợi ý. | `FR-AI-07`, `NFR-SEC-03` | S | 5 |

**Acceptance Criteria mẫu:**
- `US-14`:
  - **Given** người dùng có dị ứng `hải sản` và tủ lạnh có tôm + trứng + cà chua, **When** gọi gợi ý AI, **Then** kết quả không chứa món có tôm/hải sản và ưu tiên dùng nguyên liệu sắp hết hạn.
- `US-16`:
  - **Given** provider đang chọn bị timeout, **When** bấm "Gợi ý món ăn", **Then** hệ thống dùng Rule-based Fallback và hiển thị thông báo rõ ràng.

---

## Epic 6: Báo cáo & Quản trị (`REP`, `ADMIN`)

| ID | User Story | FR | Ưu tiên | SP |
|---|---|---|:---:|:---:|
| `US-17` | Là người dùng, tôi muốn xem biểu đồ thống kê thực phẩm đã mua, xu hướng tiêu thụ và lượng lãng phí do hết hạn theo tuần/tháng. | `FR-REP-01`, `FR-REP-02`, `FR-REP-03` | M | 3 |
| `US-18` | Là quản trị viên, tôi muốn quản lý tài khoản người dùng, danh mục chuẩn (loại, đơn vị, quy đổi), công thức mẫu và kiểm duyệt nội dung. | `FR-ADMIN-01` → `FR-ADMIN-04` | M | 5 |
| `US-19` | Là quản trị viên, tôi muốn xem số liệu vận hành cơ bản (số user, lượt gọi AI thành công/fallback). | `FR-ADMIN-05` | S | 2 |

---

## Thứ tự triển khai đề xuất (Solo Developer)

1. **Mốc 1 (Nền tảng):** `US-01`, `US-02`, `US-03`, DB schema + seed dữ liệu chuẩn.
2. **Mốc 2 (Nghiệp vụ kho & đi chợ):** `US-04`, `US-05`, `US-06`, `US-08`, `US-09`, `US-10`.
3. **Mốc 3 (Thực đơn & Công thức):** `US-11`, `US-12`, `US-13`.
4. **Mốc 4 (Tích hợp AI & Fallback):** `US-14`, `US-15`, `US-16`.
5. **Mốc 5 (Báo cáo & Quản trị):** `US-17`, `US-18`, `US-19` + `US-07` (nếu còn thời gian).
