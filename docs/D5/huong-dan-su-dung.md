# D5 — Hướng dẫn sử dụng ngắn gọn

## 1. Đăng nhập & Nhóm gia đình
- Đăng ký tài khoản mới hoặc đăng nhập bằng tài khoản demo (`demo@dichotienloi.local` / `Demo@123`).
- Vào **Gia đình** để tạo mã mời và gửi cho thành viên khác nhập mã tham gia dùng chung tủ lạnh & danh sách mua sắm.

## 2. Danh sách mua sắm (`/shopping`)
- Tạo, **sửa** hoặc xóa danh sách theo ngày hoặc theo tuần.
- Thêm, **sửa** (tên, số lượng, ghi chú) hoặc xóa thực phẩm; hệ thống tự gom nhóm theo danh mục và phân công thành viên phụ trách mua.
- Trạng thái mua sắm đồng bộ **thời gian thực qua SSE** (hiện nhãn **Trực tiếp**; tự động fallback polling 15 giây nếu mất kết nối).
- Khi mua xong, tick vào mặt hàng → bấm **"Chuyển vào tủ lạnh"** để nhập thẳng vào kho (có chỉnh nhanh hạn dùng & vị trí lưu trữ).

## 3. Tủ lạnh & Cảnh báo hạn dùng (`/fridge`)
- Các mặt hàng còn **≤ 3 ngày** sẽ tự gắn nhãn cảnh báo màu vàng (hoặc đỏ nếu đã quá hạn) và đồng bộ lên chuông thông báo.
- Bấm biểu tượng thông tin (**Bảo quản**) trên từng món để xem mẹo bảo quản theo danh mục.
- Bấm **"Đã dùng"** để trừ số lượng tồn kho (hỗ trợ quy đổi `kg ↔ g`, `lít ↔ ml`), biểu tượng bút chì để chỉnh sửa lô, hoặc **"Bỏ đi"** để ghi nhận thực phẩm lãng phí.

## 4. Thực đơn & Công thức (`/recipes`, `/meal-plan`)
- Ở `/recipes`: tìm công thức theo tên hoặc nguyên liệu sẵn có, lưu yêu thích, gắn/xem **nhãn dị ứng**, và đóng góp món mới (món chờ duyệt vẫn hiển thị với nhãn **Chờ duyệt** cho chính người tạo).
- Ở `/meal-plan`: chuyển đổi linh hoạt giữa chế độ **Theo tuần** (lịch ma trận / danh sách) và **Theo ngày**, bấm **"Đề xuất từ tủ lạnh"** để chọn nhanh món khớp tồn kho, **sửa** bữa ăn chưa nấu, bấm **"Mua nguyên liệu thiếu"** (tự phân loại đúng danh mục) hoặc **"Đánh dấu đã nấu"** để xem trước & trừ kho theo FIFO.

## 5. Gợi ý món ăn AI (`/ai-suggest`)
- Cấu hình khẩu phần, thời gian nấu tối đa, khẩu vị, dị ứng thêm và bật **Ưu tiên đồ sắp hết hạn**.
- Bấm **"Gợi ý món ăn"** (hoặc **"Gợi ý mới"** để bỏ qua cache; giới hạn 20 lượt/phút theo thành viên và 20 lượt/phút cho cả hộ để kiểm soát chi phí).
- Gemini của ứng dụng được chọn mặc định. Chủ hộ có thể vào **Cài đặt → Nhà cung cấp AI** để thêm nhiều provider custom, sửa/xóa từng cấu hình và chọn một provider đang dùng. Form thêm/sửa mở trong modal; API key được mã hóa khi lưu.
- Trang cho biết tồn kho, khẩu vị, dị ứng và hostname sẽ gửi tới provider đang chọn. Khi provider lỗi hoặc hết hạn mức, hệ thống dùng **Rule-based Fallback**; không chuyển dữ liệu sang provider custom khác.
- Thành viên xem được provider/model/hostname đang dùng nhưng không xem URL đầy đủ hay API key.
- Kết quả luôn tách rõ **Đang có** và **Cần bổ sung**; bấm **"Thêm nguyên liệu thiếu vào danh sách mua"** hoặc **"Thực đơn"** (tự giữ nhãn dị ứng) khi bạn đồng ý.

## 6. Báo cáo & Quản trị (`/reports`, `/admin`)
- Trang **Báo cáo** hiển thị số lượt giao dịch **kèm tổng khối lượng/thể tích quy đổi** (`kg`, `lít`, đơn vị đếm), số lượt điều chỉnh kho, tỷ lệ lãng phí và biểu đồ theo danh mục/xu hướng (7 hoặc 30 ngày).
- Tài khoản `admin` truy cập `/admin` để quản lý tài khoản, danh mục thực phẩm, **đơn vị tính & quy tắc quy đổi**, kiểm duyệt công thức, và theo dõi **Hiệu suất & Nhật ký lỗi AI** (provider/model, cache, fallback, độ trễ và mã lỗi).

## 7. Chạy bằng Docker (tùy chọn)
- Sau khi bật PostgreSQL và cấu hình `.env`, có thể đóng gói ứng dụng bằng `docker build -t di-cho-tien-loi .` và chạy `docker run --rm -p 3000:3000 --env-file .env di-cho-tien-loi`.
