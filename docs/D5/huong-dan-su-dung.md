# D5 — Hướng dẫn sử dụng ngắn gọn

## 1. Đăng nhập & Nhóm gia đình
- Đăng ký tài khoản mới hoặc đăng nhập bằng tài khoản demo (`demo@dichotienloi.local` / `Demo@123`).
- Vào **Gia đình** để tạo mã mời và gửi cho thành viên khác nhập mã tham gia dùng chung tủ lạnh & danh sách mua sắm.

## 2. Danh sách mua sắm (`/shopping`)
- Tạo danh sách theo ngày hoặc theo tuần.
- Thêm thực phẩm (hệ thống tự động gom nhóm theo danh mục).
- Khi mua xong, tick vào mặt hàng → bấm **"Chuyển vào tủ lạnh"** để nhập thẳng vào kho.

## 3. Tủ lạnh & Cảnh báo hạn dùng (`/fridge`)
- Các mặt hàng còn **≤ 3 ngày** sẽ tự gắn nhãn cảnh báo màu vàng (hoặc đỏ nếu đã quá hạn).
- Xem gợi ý cách bảo quản ngay dưới mỗi thẻ thực phẩm.
- Bấm **"Đã dùng"** để trừ số lượng tồn kho, hoặc **"Bỏ đi"** để ghi nhận thực phẩm lãng phí.

## 4. Thực đơn & Công thức (`/recipes`, `/meal-plan`)
- Tìm công thức theo nguyên liệu sẵn có trong tủ lạnh và bấm trái tim để lưu yêu thích.
- Thêm món vào lịch tuần → bấm **"Tạo danh sách mua nguyên liệu thiếu"** hoặc **"Đánh dấu đã nấu"** để tự trừ kho.

## 5. Gợi ý món ăn AI (`/ai-suggest`)
- Cấu hình khẩu phần, thời gian nấu tối đa, dị ứng thêm và bật **Ưu tiên đồ sắp hết hạn**.
- Bấm **"Gợi ý món ăn"** (hoặc **"Gợi ý mới"** để bỏ qua cache).
- Nếu chưa cấu hình `GEMINI_API_KEY` hoặc mạng/API lỗi, hệ thống sẽ tự chuyển sang **Rule-based Fallback** và hiển thị thông báo màu vàng ở đầu danh sách.
- Kết quả luôn tách rõ **Đang có** và **Cần bổ sung**; bấm **"Thêm nguyên liệu thiếu vào danh sách mua"** khi bạn đồng ý.

## 6. Báo cáo & Quản trị (`/reports`, `/admin`)
- Trang **Báo cáo** hiển thị số lượt mua, tiêu thụ, lãng phí và biểu đồ theo danh mục (7 hoặc 30 ngày).
- Tài khoản `admin` truy cập `/admin` để quản lý người dùng và xem thống kê lượt gọi AI (`Gemini / Cache / Fallback`).
