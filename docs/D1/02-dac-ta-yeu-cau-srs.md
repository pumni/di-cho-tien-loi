# D1.2 — Đặc tả yêu cầu phần mềm (SRS)

## 1. Giới thiệu

### 1.1. Mục đích
Tài liệu này đặc tả đầy đủ các yêu cầu chức năng (Functional Requirements — FR) và yêu cầu phi chức năng (Non-Functional Requirements — NFR) cho **Hệ thống đi chợ tiện lợi**, làm cơ sở trực tiếp cho thiết kế hệ thống (D2), lập trình (D3) và kiểm thử (D4).

### 1.2. Quy ước mức ưu tiên (MoSCoW)
- **M (Must have):** Bắt buộc có trong MVP để hệ thống chạy thông các quy trình cốt lõi.
- **S (Should have):** Nên có để hoàn thiện trải nghiệm nghiệp vụ theo đề bài.
- **C (Could have):** Có thể làm nếu còn thời gian trong phạm vi MVP.
- **W (Won't have this time):** Nằm ngoài MVP (để dành cho giai đoạn bonus/mở rộng).

---

## 2. Đối tượng sử dụng & Phân quyền (Actors)

| Mã vai trò | Tên vai trò | Mô tả quyền hạn chính |
|---|---|---|
| `owner` | Người nội trợ (Chủ hộ) | Quản lý nhóm gia đình, tạo/sửa/xóa danh sách mua sắm, quản lý tủ lạnh, lập thực đơn, sử dụng gợi ý AI, xem báo cáo & thống kê. |
| `member` | Thành viên gia đình | Xem và cập nhật trạng thái các danh sách mua sắm được chia sẻ trong nhóm, xem tủ lạnh & thực đơn gia đình, nhận gợi ý AI & ghi nhận đã sử dụng thực phẩm. |
| `admin` | Quản trị viên | Quản lý tài khoản người dùng, quản lý danh mục chuẩn (loại thực phẩm, đơn vị tính, quy đổi đơn vị, công thức mẫu), kiểm duyệt nội dung người dùng tạo, xem thống kê vận hành. |

> *Ghi chú:* Một người dùng mới đăng ký mặc định có thể tự tạo một nhóm gia đình (trở thành `owner` của nhóm đó) hoặc tham gia một nhóm đã có bằng mã mời (với vai trò `member`).

---

## 3. Yêu cầu chức năng (FR)

### 3.1. Xác thực & Hồ sơ cá nhân (`AUTH`)

| Mã | Yêu cầu chức năng | Ưu tiên | Vai trò |
|---|---|:---:|---|
| `FR-AUTH-01` | Đăng ký tài khoản mới bằng email, mật khẩu và họ tên. | M | Khách |
| `FR-AUTH-02` | Đăng nhập và đăng xuất bằng email/mật khẩu; phiên làm việc dùng HTTP-only cookie. | M | Tất cả |
| `FR-AUTH-03` | Phân quyền truy cập theo vai trò (`owner`, `member`, `admin`) trên cả giao diện và API. | M | Tất cả |
| `FR-AUTH-04` | Thiết lập hồ sơ ăn uống cá nhân/gia đình: khẩu vị ưu thích, danh sách **dị ứng thực phẩm** (ràng buộc cứng), mục tiêu dinh dưỡng cơ bản. | S | Owner, Member |

### 3.2. Nhóm gia đình (`FAM`)

| Mã | Yêu cầu chức năng | Ưu tiên | Vai trò |
|---|---|:---:|---|
| `FR-FAM-01` | Tạo nhóm gia đình mới; người tạo trở thành `owner`. | M | Owner |
| `FR-FAM-02` | Mời thành viên gia đình tham gia nhóm thông qua mã mời/link mời có hạn hoặc email đã đăng ký. | M | Owner |
| `FR-FAM-03` | Xem danh sách thành viên trong nhóm và gỡ thành viên khỏi nhóm. | S | Owner |

### 3.3. Quản lý danh sách mua sắm (`SHOP`)

| Mã | Yêu cầu chức năng | Ưu tiên | Vai trò |
|---|---|:---:|---|
| `FR-SHOP-01` | Tạo, xem, sửa, xóa danh sách mua sắm theo **ngày** hoặc **tuần**. | M | Owner, Member |
| `FR-SHOP-02` | Thêm, sửa, xóa mặt hàng trong danh sách gồm: tên/thực phẩm chuẩn, số lượng, đơn vị tính, danh mục (rau củ, thịt cá, đồ khô, gia vị…), ghi chú. | M | Owner, Member |
| `FR-SHOP-03` | Tự động gom nhóm hiển thị mặt hàng theo danh mục thực phẩm. | M | Owner, Member |
| `FR-SHOP-04` | Chia sẻ danh sách mua sắm với các thành viên trong nhóm gia đình. | M | Owner |
| `FR-SHOP-05` | Cập nhật trạng thái từng mặt hàng (`chưa mua` / `đã mua`) và đồng bộ gần thời gian thực (auto-refresh/polling định kỳ + cập nhật tức thì khi thao tác). | M | Owner, Member |
| `FR-SHOP-06` | Sau khi hoàn tất mua (hoặc cho từng mục đã mua), chuyển tự động thực phẩm vào kho tủ lạnh (cho phép chỉnh nhanh ngày hết hạn & vị trí lưu trữ trước khi xác nhận). | M | Owner, Member |
| `FR-SHOP-07` | Phân công thành viên phụ trách mua từng mặt hàng trong danh sách. | C | Owner |

### 3.4. Quản lý thực phẩm trong tủ lạnh (`FRIDGE`)

| Mã | Yêu cầu chức năng | Ưu tiên | Vai trò |
|---|---|:---:|---|
| `FR-FRIDGE-01` | Thêm mới, xem, chỉnh sửa, xóa thực phẩm trong tủ lạnh gồm: tên, danh mục, số lượng, đơn vị tính, ngày nhập, ngày hết hạn, vị trí lưu trữ (`ngăn mát`, `ngăn đông`, `kệ khô`…). | M | Owner, Member |
| `FR-FRIDGE-02` | Tìm kiếm thực phẩm theo tên và lọc theo danh mục, vị trí lưu trữ, hoặc trạng thái hạn dùng (`còn hạn`, `sắp hết hạn`, `đã hết hạn`). | M | Owner, Member |
| `FR-FRIDGE-03` | Phát hiện và gửi cảnh báo/thông báo cho các thực phẩm **sắp hết hạn trong vòng 3 ngày** và đã hết hạn (chạy qua lịch/kiểm tra khi truy cập & job định kỳ). | M | Hệ thống, Owner, Member |
| `FR-FRIDGE-04` | Hiển thị gợi ý cách bảo quản tối ưu theo nhóm thực phẩm (lấy từ dữ liệu chuẩn của danh mục). | S | Owner, Member |
| `FR-FRIDGE-05` | Ghi nhận tiêu thụ/sử dụng thực phẩm và tự động trừ số lượng tồn kho (có quy đổi đơn vị cơ bản nếu cùng nhóm đo lường); không cho phép số lượng âm. | M | Owner, Member |
| `FR-FRIDGE-06` | Ghi nhận thực phẩm hết hạn/hỏng bị loại bỏ để lưu vào lịch sử lãng phí. | M | Owner, Member |

### 3.5. Lên kế hoạch bữa ăn & Công thức (`MEAL`)

| Mã | Yêu cầu chức năng | Ưu tiên | Vai trò |
|---|---|:---:|---|
| `FR-MEAL-01` | Tạo, xem, sửa, xóa kế hoạch bữa ăn (thực đơn) theo **ngày** hoặc **tuần**, chia theo bữa (`sáng`, `trưa`, `tối`, `phụ`). | M | Owner, Member |
| `FR-MEAL-02` | Xem chi tiết công thức nấu ăn gồm: tên món, mô tả, nguyên liệu định lượng, hướng dẫn chế biến, thời gian nấu, khẩu phần, nhãn dị ứng. | M | Owner, Member |
| `FR-MEAL-03` | Tìm kiếm công thức theo tên hoặc theo nguyên liệu sẵn có trong tủ lạnh. | M | Owner, Member |
| `FR-MEAL-04` | Lưu trữ công thức yêu thích và xem các món ăn phổ biến (dựa trên lượt lưu/lượt nấu). | S | Owner, Member |
| `FR-MEAL-05` | Tự động so sánh tổng nguyên liệu của thực đơn với tồn kho tủ lạnh và tạo **danh sách mua sắm** cho các nguyên liệu thiếu hụt (sau bước người dùng xác nhận). | M | Owner, Member |
| `FR-MEAL-06` | Đánh dấu "Đã nấu" cho một bữa ăn trong kế hoạch để tự động trừ nguyên liệu đã dùng khỏi tủ lạnh (có bước xem trước & xác nhận số lượng). | M | Owner, Member |

### 3.6. Gợi ý món ăn thông minh bằng AI (`AI`)

| Mã | Yêu cầu chức năng | Ưu tiên | Vai trò |
|---|---|:---:|---|
| `FR-AI-01` | Gợi ý danh sách món ăn từ thực phẩm hiện có trong tủ lạnh, **ưu tiên nguyên liệu sắp hết hạn (≤ 3 ngày)** và tôn trọng ràng buộc (khẩu vị, dị ứng, dinh dưỡng cơ bản, thời gian nấu). | M | Owner, Member |
| `FR-AI-02` | Với mỗi món gợi ý, hiển thị công thức tóm tắt/chi tiết và tách rõ 2 nhóm: **Nguyên liệu đang có** và **Nguyên liệu cần bổ sung**. | M | Owner, Member |
| `FR-AI-03` | Hậu xử lý kết quả AI: kiểm tra schema JSON, đối chiếu lại nguyên liệu với kho thực phẩm thực tế trong DB để tránh AI "bịa" nguyên liệu, và lọc bỏ món vi phạm dị ứng cứng. | M | Hệ thống |
| `FR-AI-04` | Human-in-the-loop: người dùng xác nhận trước khi thêm món gợi ý vào thực đơn, tạo danh sách mua nguyên liệu thiếu, hoặc trừ tồn kho. | M | Owner, Member |
| `FR-AI-05` | Fallback tự động: khi provider AI đang được chọn lỗi, timeout hoặc hết quota, hệ thống chuyển sang thuật toán khớp luật (**Rule-based Matching**) trên kho công thức sẵn có và thông báo rõ trạng thái cho người dùng. | M | Hệ thống |
| `FR-AI-06` | Lưu cache kết quả gợi ý theo chữ ký `(tồn kho + ràng buộc + provider/model + phiên bản prompt/schema)` trong thời gian ngắn để giảm chi phí API và độ trễ; hỗ trợ nút "Gợi ý mới" khi người dùng muốn làm mới. | S | Hệ thống |
| `FR-AI-07` | Gemini của ứng dụng là lựa chọn mặc định. Chủ hộ có thể lưu nhiều provider custom, chọn một provider đang dùng, sửa hoặc xóa cấu hình; thành viên xem được provider/hostname đang nhận dữ liệu. | S | Owner, Member |

### 3.7. Báo cáo & Thống kê (`REP`)

| Mã | Yêu cầu chức năng | Ưu tiên | Vai trò |
|---|---|:---:|---|
| `FR-REP-01` | Thống kê thực phẩm đã mua theo khoảng thời gian (tuần/tháng) và theo danh mục. | M | Owner, Member |
| `FR-REP-02` | Thống kê xu hướng tiêu thụ thực phẩm trong gia đình theo thời gian. | S | Owner, Member |
| `FR-REP-03` | Báo cáo số lượng/tỷ lệ thực phẩm bị lãng phí do hết hạn (theo thời gian và theo danh mục). | M | Owner, Member |

### 3.8. Quản trị hệ thống (`ADMIN`)

| Mã | Yêu cầu chức năng | Ưu tiên | Vai trò |
|---|---|:---:|---|
| `FR-ADMIN-01` | Quản lý tài khoản người dùng (xem danh sách, tạo, chỉnh sửa vai trò/trạng thái khóa, xóa tài khoản). | M | Admin |
| `FR-ADMIN-02` | Quản lý danh mục dữ liệu chuẩn: loại thực phẩm (kèm gợi ý bảo quản), đơn vị tính và hệ số quy đổi đơn vị. | M | Admin |
| `FR-ADMIN-03` | Quản lý kho công thức nấu ăn nền (thêm, sửa, xóa, duyệt công thức). | M | Admin |
| `FR-ADMIN-04` | Kiểm soát/kiểm duyệt nội dung do người dùng nhập (thực phẩm/công thức tùy chỉnh không hợp lệ hoặc trùng lặp). | S | Admin |
| `FR-ADMIN-05` | Xem thống kê vận hành cơ bản (số lượng user, bản ghi kho, lượt gọi AI thành công/fallback). | S | Admin |

### 3.9. Ngoài phạm vi MVP (`W` — Won't have this time)
- `FR-BONUS-01` (W): Nhận diện hóa đơn/ảnh thực phẩm bằng OCR/Vision.
- `FR-BONUS-02` (W): Dự đoán mức tiêu thụ bằng mô hình ML.
- `FR-BONUS-03` (W): Đồng bộ WebSocket hai chiều tức thì quy mô lớn.
- `FR-BONUS-04` (W): Bảng tính dinh dưỡng chi tiết theo cơ sở dữ liệu quốc gia.

---

## 4. Yêu cầu phi chức năng (NFR)

| Mã | Nhóm | Yêu cầu | Tiêu chí đo lường | Ưu tiên |
|---|---|---|---|:---:|
| `NFR-SEC-01` | Bảo mật | Mật khẩu phải được băm an toàn (Argon2id hoặc bcrypt). | Không lưu mật khẩu dạng plain text trong DB. | M |
| `NFR-SEC-02` | Bảo mật | Kiểm soát truy cập RBAC & cô lập dữ liệu giữa các nhóm gia đình. | User nhóm A không đọc/sửa được dữ liệu nhóm B (trả HTTP 403/404). | M |
| `NFR-SEC-03` | Bảo mật | Không lộ API key của các provider, DB URL hoặc secret auth ở client/log/Git. | Provider key chỉ được dùng phía server, mã hóa khi lưu; URL tùy chỉnh được kiểm tra SSRF; `.env` nằm trong `.gitignore`. | M |
| `NFR-SEC-04` | Bảo mật | Validate toàn bộ dữ liệu đầu vào ở phía server bằng Zod. | Đầu vào sai kiểu/âm/quá dài bị từ chối với HTTP 400 và thông báo rõ ràng. | M |
| `NFR-PRIV-01` | Quyền riêng tư | Tối thiểu hóa dữ liệu cá nhân thu thập. | Chỉ thu thập tên, email, mật khẩu, sở thích/dị ứng ăn uống phục vụ tính năng. | M |
| `NFR-UX-01` | Khả dụng | Giao diện đáp ứng (responsive) trên cả desktop và mobile. | Hiển thị tốt từ độ rộng 375px đến 1440px, không tràn ngang. | M |
| `NFR-UX-02` | Khả dụng | Thông báo lỗi, trạng thái loading và trạng thái rỗng rõ ràng bằng tiếng Việt. | Mọi thao tác bất đồng bộ có feedback rõ ràng. | M |
| `NFR-AI-01` | Chịu lỗi AI | Suy giảm hợp lý khi provider AI đang chọn lỗi, timeout hoặc hết hạn mức. | Fallback sang Rule-based mà không làm crash luồng; không gửi dữ liệu sang provider khác ngoài lựa chọn của owner. | M |
| `NFR-AI-02` | Chi phí AI | Kiểm soát hạn mức lời gọi và cache kết quả. | Caching ngắn hạn + giới hạn tốc độ gọi theo user và nhóm gia đình. | S |
| `NFR-AI-03` | Đạo đức/An toàn | Không tự ý đưa ra tư vấn y tế; cảnh báo dị ứng rõ ràng. | Hiển thị disclaimer khi gợi ý món ăn có ràng buộc dị ứng/dinh dưỡng. | M |
| `NFR-PERF-01` | Hiệu năng | Thời gian phản hồi các API CRUD thông thường nhanh. | ≤ 500ms ở môi trường local (không tính thời gian chờ Gemini API). | S |
| `NFR-REL-01` | Toàn vẹn dữ liệu | Các nghiệp vụ cập nhật nhiều bảng (mua xong → nhập kho, nấu → trừ kho) dùng transaction. | Không xảy ra trạng thái nửa chừng khi có lỗi giữa chừng. | M |
| `NFR-MAINT-01` | Bảo trì | Kiến trúc phân lớp rõ ràng, mã nguồn tuân thủ TypeScript strict & ESLint. | Build/typecheck sạch lỗi; tách biệt rõ Service / Repository / AI Facade. | M |

---

## 5. Giả định & Ràng buộc

- Người dùng truy cập ứng dụng qua trình duyệt web hiện đại có kết nối Internet.
- Gemini từ biến môi trường vẫn là provider mặc định nếu hộ chưa cấu hình provider riêng; khi không có provider khả dụng, hệ thống vẫn hoạt động bằng Rule-based Fallback.
- Đơn vị tính hỗ trợ quy đổi trong cùng một chiều đo lường (`g` ↔ `kg`, `ml` ↔ `lít`); các đơn vị đếm theo vật phẩm (`quả`, `bó`, `gói`, `hộp`) so khớp khi cùng đơn vị.
