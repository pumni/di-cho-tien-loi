# D2.4 — Đặc tả REST API (Next.js Route Handlers)

## 1. Quy ước chung

- **Base URL:** `/api`
- **Xác thực:** HTTP-only session cookie (`session_token`). Các route yêu cầu đăng nhập sẽ trả `401 Unauthorized` nếu chưa xác thực.
- **Phân quyền:**
  - `user` (`owner` / `member`): chỉ thao tác trên dữ liệu thuộc `household_id` của chính mình (sai nhóm trả `403 Forbidden`).
  - `admin`: chỉ tài khoản `role === 'admin'` mới gọi được `/api/admin/**`.
- **Định dạng response chuẩn:**
  - Thành công: `{ "data": <payload>, "meta": { ... } }`
  - Lỗi: `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [...] } }`
- **Mã trạng thái HTTP chuẩn:** `200`, `201`, `400`, `401`, `403`, `404`, `409`, `429`, `500`.

---

## 2. Danh mục Endpoints

### 2.1. Auth & Hồ sơ ăn uống (`/api/auth`, `/api/profile`)

| Method | Endpoint | Quyền | Mô tả |
|---|---|:---:|---|
| `POST` | `/api/auth/register` | Public | Đăng ký tài khoản mới + tự tạo nhóm gia đình mặc định (`owner`) |
| `POST` | `/api/auth/login` | Public | Đăng nhập & set HTTP-only cookie |
| `POST` | `/api/auth/logout` | Auth | Đăng xuất & xóa cookie |
| `GET` | `/api/auth/me` | Auth | Lấy thông tin user, vai trò, nhóm gia đình hiện tại |
| `GET` | `/api/profile/preferences` | Auth | Lấy khẩu vị, dị ứng, chế độ ăn, khẩu phần mặc định |
| `PUT` | `/api/profile/preferences` | Auth | Cập nhật hồ sơ ăn uống |

### 2.2. Nhóm gia đình (`/api/family`)

| Method | Endpoint | Quyền | Mô tả |
|---|---|:---:|---|
| `GET` | `/api/family` | Auth | Thông tin nhóm gia đình & danh sách thành viên |
| `POST` | `/api/family/invites` | Owner | Tạo mã mời tham gia nhóm (có hạn dùng) |
| `POST` | `/api/family/join` | Auth | Tham gia nhóm gia đình bằng mã mời |
| `DELETE` | `/api/family/members/:userId` | Owner | Gỡ thành viên khỏi nhóm |

### 2.3. Danh sách mua sắm (`/api/shopping-lists`)

| Method | Endpoint | Quyền | Mô tả |
|---|---|:---:|---|
| `GET` | `/api/shopping-lists` | Auth | Danh sách mua sắm của nhóm (lọc `periodType`, `date`) |
| `POST` | `/api/shopping-lists` | Auth | Tạo danh sách mua sắm mới |
| `GET` | `/api/shopping-lists/:id` | Auth | Chi tiết danh sách (gom nhóm theo danh mục) |
| `PATCH` | `/api/shopping-lists/:id` | Auth | Sửa tiêu đề, ngày, trạng thái chia sẻ (`isShared`) |
| `DELETE` | `/api/shopping-lists/:id` | Auth | Xóa danh sách mua sắm |
| `POST` | `/api/shopping-lists/:id/items` | Auth | Thêm mặt hàng vào danh sách |
| `PATCH` | `/api/shopping-lists/:id/items/:itemId` | Auth | Sửa mặt hàng hoặc toggle `isPurchased` |
| `DELETE` | `/api/shopping-lists/:id/items/:itemId` | Auth | Xóa mặt hàng khỏi danh sách |
| `POST` | `/api/shopping-lists/:id/move-to-fridge` | Auth | Chuyển các mặt hàng đã mua vào kho tủ lạnh (transaction) |

### 2.4. Kho thực phẩm tủ lạnh (`/api/fridge`)

| Method | Endpoint | Quyền | Mô tả |
|---|---|:---:|---|
| `GET` | `/api/fridge` | Auth | Lấy danh sách thực phẩm (lọc `q`, `categoryId`, `location`, `expiryState`) |
| `POST` | `/api/fridge` | Auth | Thêm thực phẩm mới vào kho |
| `PATCH` | `/api/fridge/:id` | Auth | Cập nhật thông tin/số lượng/hạn dùng/vị trí |
| `DELETE` | `/api/fridge/:id` | Auth | Xóa bản ghi (nếu nhập nhầm) |
| `POST` | `/api/fridge/:id/consume` | Auth | Ghi nhận sử dụng & trừ tồn kho (có quy đổi đơn vị) |
| `POST` | `/api/fridge/:id/waste` | Auth | Đánh dấu hết hạn/hỏng bị bỏ đi (ghi lịch sử lãng phí) |

### 2.5. Công thức & Kế hoạch bữa ăn (`/api/recipes`, `/api/meal-plans`)

| Method | Endpoint | Quyền | Mô tả |
|---|---|:---:|---|
| `GET` | `/api/recipes` | Auth | Tìm kiếm công thức (`q`, `byFridge`, `popular`, `favoritesOnly`) |
| `GET` | `/api/recipes/:id` | Auth | Chi tiết công thức + đối chiếu nguyên liệu với tủ lạnh |
| `POST` | `/api/recipes/:id/favorite` | Auth | Toggle lưu công thức yêu thích |
| `GET` | `/api/meal-plans` | Auth | Lấy thực đơn theo `startDate` & `endDate` |
| `POST` | `/api/meal-plans` | Auth | Tạo kế hoạch bữa ăn (ngày/tuần) |
| `POST` | `/api/meal-plans/:id/entries` | Auth | Thêm món vào bữa (`breakfast`/`lunch`/`dinner`/`snack`) |
| `DELETE` | `/api/meal-plans/entries/:entryId` | Auth | Xóa món khỏi thực đơn |
| `GET` | `/api/meal-plans/:id/missing-ingredients` | Auth | Tính toán danh sách nguyên liệu thiếu so với tủ lạnh |
| `POST` | `/api/meal-plans/:id/generate-shopping-list` | Auth | Tạo danh sách mua sắm từ nguyên liệu thiếu đã xác nhận |
| `POST` | `/api/meal-plans/entries/:entryId/cook` | Auth | Đánh dấu "Đã nấu" & trừ tồn kho (transaction) |

### 2.6. Gợi ý món ăn AI (`/api/ai`)

| Method | Endpoint | Quyền | Mô tả |
|---|---|:---:|---|
| `POST` | `/api/ai/recommendations` | Auth | Gọi `MealRecommendationFacade` (có cache & fallback rule-based) |

**Ví dụ Request (`POST /api/ai/recommendations`):**
```json
{
  "servings": 3,
  "maxPrepMinutes": 35,
  "cuisinePreference": "Việt Nam",
  "prioritizeExpiring": true,
  "extraAllergies": ["đậu phộng"],
  "forceRefresh": false
}
```

**Ví dụ Response (`200 OK`):**
```json
{
  "data": {
    "source": "gemini",
    "notice": null,
    "disclaimer": "Gợi ý mang tính tham khảo; vui lòng kiểm tra lại thành phần dị ứng trước khi chế biến.",
    "suggestions": [
      {
        "title": "Trứng chiên cà chua",
        "description": "Món nhanh gọn tận dụng cà chua sắp hết hạn.",
        "prepMinutes": 15,
        "servings": 3,
        "usesExpiringItems": ["Cà chua"],
        "availableIngredients": [
          { "name": "Cà chua", "required": "300 g", "inFridge": "400 g" },
          { "name": "Trứng gà", "required": "4 quả", "inFridge": "6 quả" }
        ],
        "missingIngredients": [
          { "name": "Hành lá", "quantity": 1, "unitCode": "bo" }
        ],
        "steps": ["Rửa sạch cà chua, thái múi cau.", "Đánh trứng và chiên cùng cà chua."]
      }
    ]
  }
}
```

### 2.7. Thông báo, Báo cáo & Danh mục dùng chung

| Method | Endpoint | Quyền | Mô tả |
|---|---|:---:|---|
| `GET` | `/api/notifications` | Auth | Lấy thông báo sắp hết hạn (≤ 3 ngày) & hệ thống |
| `PATCH` | `/api/notifications/:id/read` | Auth | Đánh dấu đã đọc |
| `GET` | `/api/reports/summary` | Auth | Thống kê đã mua, xu hướng tiêu thụ & lãng phí (`range=week|month`) |
| `GET` | `/api/catalog` | Auth | Lấy danh mục `food_categories` và `units` chuẩn cho dropdown UI |

### 2.8. Quản trị hệ thống (`/api/admin`)

| Method | Endpoint | Quyền | Mô tả |
|---|---|:---:|---|
| `GET/POST/PATCH/DELETE` | `/api/admin/users` | Admin | Quản lý tài khoản người dùng (`DELETE` nhận `?id=<uuid>` hoặc JSON `{ id }`) |
| `GET/POST` | `/api/admin/categories` | Admin | Liệt kê & tạo danh mục thực phẩm chuẩn |
| `PATCH/DELETE` | `/api/admin/categories/:id` | Admin | Sửa & xóa danh mục thực phẩm |
| `GET/POST` | `/api/admin/units` | Admin | Liệt kê đơn vị tính, quy tắc quy đổi & tạo đơn vị mới |
| `PATCH/DELETE` | `/api/admin/units/:id` | Admin | Sửa & xóa đơn vị tính |
| `GET/POST/PATCH/DELETE` | `/api/recipes` & `/api/recipes/:id` | Auth / Admin | CRUD công thức; riêng `admin` xem được cả công thức chờ duyệt và cập nhật `isApproved` |
| `GET` | `/api/admin/metrics` | Admin | Thống kê vận hành (tổng user, bản ghi kho, lượt gọi AI / fallback) |

> *Ghi chú đồng bộ:* Ngoài `POST /api/meal-plans/entries/:entryId/cook`, API hỗ trợ thêm `GET /api/meal-plans/entries/:entryId/cook` để xem trước danh sách lô nguyên liệu sẽ trừ theo thứ tự **FIFO (`expiryDate ASC`)** và tỷ lệ khẩu phần trước khi người dùng xác nhận. Toàn bộ tham số `[id]` đều được kiểm tra UUID và map mã lỗi PostgreSQL (`22P02` → `400`, `23505`/`23503` → `409`).
