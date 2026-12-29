# D1.1 — Khảo sát hệ thống tương tự

## 1. Mục tiêu khảo sát

Phân tích 3 sản phẩm phổ biến liên quan đến **quản lý đi chợ, nguyên liệu sẵn có và lên kế hoạch bữa ăn** để:
- Rút ra các chức năng nền tảng đã được kiểm chứng.
- Xác định khoảng trống nghiệp vụ mà giải pháp của dự án cần giải quyết.

---

## 2. Phân tích từng sản phẩm

### 2.1. Bring! Shopping Lists
- **Mô tả:** Ứng dụng danh sách mua sắm chia sẻ phổ biến cho hộ gia đình/nhóm bạn.
- **Điểm mạnh:**
  - Giao diện trực quan theo nhóm danh mục thực phẩm (rau củ, thịt cá, đồ khô, gia vị…).
  - Chia sẻ danh sách mua sắm giữa nhiều thành viên trong gia đình và đồng bộ trạng thái mua nhanh chóng.
  - Gợi ý mặt hàng hay mua lặp lại.
- **Hạn chế:**
  - Không quản lý tồn kho thực phẩm trong tủ lạnh và không theo dõi hạn sử dụng sau khi mua.
  - Không tự động chuyển mặt hàng đã mua vào kho.
  - Không có gợi ý món ăn AI dựa trên đồ sắp hết hạn.

### 2.2. SuperCook
- **Mô tả:** Nền tảng tìm kiếm công thức nấu ăn dựa trên nguyên liệu sẵn có tại nhà.
- **Điểm mạnh:**
  - Nhập danh sách nguyên liệu hiện có để tìm món ăn nấu được ngay.
  - Liệt kê rõ nguyên liệu còn thiếu cho từng công thức.
  - Giảm lãng phí thực phẩm nhờ tận dụng đồ đang có.
- **Hạn chế:**
  - Không hỗ trợ quản lý hạn sử dụng (ngày hết hạn, cảnh báo trước 3 ngày) và vị trí lưu trữ trong tủ lạnh.
  - Chưa gắn liền với quy trình **đi chợ → nhập kho → nấu → trừ tồn kho**.
  - Gợi ý dựa chủ yếu vào khớp từ khóa cố định, chưa linh hoạt với ràng buộc khẩu vị/dị ứng cá nhân bằng AI.

### 2.3. Mealime
- **Mô tả:** Ứng dụng lập thực đơn hàng tuần cá nhân hóa theo chế độ ăn và tự sinh danh sách đi chợ.
- **Điểm mạnh:**
  - Cho phép chọn chế độ ăn, khẩu vị, dị ứng, số khẩu phần.
  - Tự động sinh danh sách mua sắm tổng hợp từ thực đơn tuần đã chọn.
  - Trải nghiệm lên kế hoạch bữa ăn gọn gàng, rõ bước chế biến.
- **Hạn chế:**
  - Không biết trong tủ lạnh hiện đang còn nguyên liệu gì để trừ ra khỏi danh sách đi chợ.
  - Thiếu chức năng thống kê thực phẩm đã mua và lượng bị lãng phí do hết hạn.
  - Kho công thức thiên về ẩm thực phương Tây, ít phù hợp với thói quen đi chợ/nấu ăn gia đình Việt Nam.

---

## 3. Bảng so sánh tổng hợp

| Tiêu chí | Bring! | SuperCook | Mealime | **Giải pháp của dự án** |
|---|:---:|:---:|:---:|:---:|
| Danh sách mua sắm theo ngày/tuần & danh mục | Có | Không | Có (theo thực đơn) | **Có** |
| Chia sẻ danh sách nhóm gia đình | Có | Không | Hạn chế | **Có** |
| Quản lý tủ lạnh (số lượng, đơn vị, vị trí) | Không | Cơ bản | Không | **Có** |
| Cảnh báo thực phẩm sắp hết hạn (trước 3 ngày) | Không | Không | Không | **Có** |
| Tự động đẩy đồ đã mua vào kho tủ lạnh | Không | Không | Không | **Có** |
| Lên thực đơn ngày/tuần & tự tạo danh sách thiếu | Không | Không | Có (không trừ kho) | **Có (có trừ kho)** |
| Gợi ý món ăn AI theo tồn kho + dị ứng/khẩu vị | Không | Chỉ khớp từ khóa | Có lọc, không theo kho | **Có (Hybrid AI + Fallback)** |
| Trừ tồn kho sau khi chọn nấu | Không | Không | Không | **Có** |
| Thống kê mua sắm, tiêu thụ & lãng phí hết hạn | Không | Không | Không | **Có** |
| Quản trị danh mục chuẩn (loại, đơn vị, công thức) | Nội bộ | Nội bộ | Nội bộ | **Có (trang Admin)** |

---

## 4. Chức năng tham chiếu & Điểm khác biệt

### Chức năng tham chiếu kế thừa
- Phân loại danh sách mua sắm theo nhóm thực phẩm rõ ràng (từ *Bring!*).
- Hiển thị rõ **nguyên liệu đang có / cần bổ sung** cho mỗi công thức (từ *SuperCook*).
- Thiết lập ràng buộc khẩu vị, dị ứng và sinh danh sách mua sắm từ thực đơn tuần (từ *Mealime*).

### Điểm khác biệt cốt lõi của dự án
1. **Vòng lặp dữ liệu khép kín:** *Mua sắm → Tự động nhập tủ lạnh → Cảnh báo hết hạn → Gợi ý AI ưu tiên đồ sắp hết hạn → Chọn nấu & trừ tồn kho → Thống kê lãng phí*.
2. **AI có kiểm soát (Hybrid & Human-in-the-loop):** Kết hợp LLM (Gemini) với lớp hậu xử lý đối chiếu trực tiếp dữ liệu tồn kho và kiểm tra dị ứng cứng trong PostgreSQL; có cơ chế **Rule-based Fallback** khi AI lỗi/hết quota.
3. **Chuẩn hóa dữ liệu Việt Nam:** Danh mục thực phẩm, đơn vị tính và quy đổi cơ bản phù hợp bữa cơm gia đình Việt (kg/g, lít/ml, quả, bó, muỗng…).
