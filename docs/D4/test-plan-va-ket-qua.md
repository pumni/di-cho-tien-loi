# D4 — Kế hoạch kiểm thử & Kết quả

## 1. Phạm vi & Chiến lược kiểm thử

1. **Unit test tự động (`bun run test:unit`):**
   - Quy đổi đơn vị tính (`UnitConverter`: `kg <-> g`, `l <-> ml`, chặn quy đổi khác chiều).
   - Chuẩn hóa văn bản tiếng Việt & tính số ngày còn lại đến hạn dùng (`normalizeText`, `daysUntil`).
   - Hậu xử lý AI (`RecommendationPostProcessor`): parse JSON có bọc markdown fence, đối chiếu nguyên liệu với tủ lạnh (có quy đổi đơn vị & gắn cờ sắp hết hạn), lọc bỏ món vi phạm dị ứng cứng.
   - Cơ chế chịu lỗi (`MealRecommendationFacade`): mô phỏng provider đang chọn timeout/lỗi → chuyển sang `RuleBasedFallbackStrategy`.
   - BYOK helpers: mã hóa/giải mã API key, mask key, phân loại metadata provider và kiểm tra URL outbound/SSRF.
   - Chốt an toàn DB test: từ chối URL thiếu, sai giao thức hoặc tên database không có thành phần `test`.
   - Route Handler đại diện `POST /api/fridge/[id]/consume`: HTTP 401, body quantity không hợp lệ và truyền household/user đã xác thực vào service.
2. **Integration test dịch vụ với PostgreSQL (`bun run test:integration`):**
   - Chỉ nhận `TEST_DATABASE_URL` trỏ tới database riêng có tên chứa `test`; runner chuyển URL này thành `DATABASE_URL` cho tiến trình con.
   - Mỗi flow tự tạo và dọn household riêng bằng `beforeEach`/`afterEach`; không phụ thuộc test setup đứng trước.
   - **Luồng 1:** Tạo danh sách mua sắm → tick đã mua → chuyển vào tủ lạnh (transaction) → trừ tồn kho có quy đổi đơn vị (`0.2 kg` từ `500 g` còn `300 g`) → kiểm tra lịch sử `purchase` và `consume`.
   - **Luồng 2:** Lập thực đơn tuần → tính nguyên liệu thiếu → đánh dấu **"Đã nấu"** → gọi `MealRecommendationFacade` với provider giả → loại món có hải sản khi dị ứng `hải sản` → kiểm tra gợi ý không làm đổi tồn kho.
   - **Luồng 3:** Kiểm tra lỗi riêng tư ở service có `statusCode=403` và `code=FORBIDDEN`; đồng thời kiểm tra FIFO và dedup thông báo.
   - **Luồng 4:** Gộp mua sắm `g + kg` và xác nhận lượng sau quy đổi.
   - **Luồng 5:** Lưu, chọn, bỏ chọn và xóa provider của household.
   - **Luồng 6:** Consume vượt tồn kho bị từ chối; quantity và transaction `consume` không đổi.
   - **Luồng 7:** Đánh dấu thực phẩm hỏng đặt quantity về `0`, status `wasted`, ghi transaction `waste` với lượng cũ.
   - **Luồng 8:** `PATCH /api/fridge/[id]` đổi quantity và ghi đúng delta `adjust` trong transaction.
   - **Luồng 9:** Cache AI PostgreSQL trả `cache` khi còn hạn và gọi provider lại khi hết hạn.
   - **Luồng 10:** Hai lần consume đồng thời không thể dùng chung một lượng tồn kho.
   - **Luồng 11:** `PATCH` không thể sửa thực phẩm thuộc household khác.
   - **Luồng 12:** Lỗi ghi AI cache và call log không làm kết quả provider hợp lệ biến thành fallback.
   - Các flow dùng PostgreSQL thật; provider AI được giả lập nên suite không cần API key và không gọi dịch vụ ngoài.
3. **Browser E2E (`bun run test:e2e`):** một Chromium journey đăng nhập → tạo list → thêm Bí đỏ `500 g` → đánh dấu đã mua → nhập kho → dùng `100 g`; xác nhận giao diện còn `400 g`.

## 2. Bộ Test Case chính

| Mã TC | Chức năng | Đầu vào / Thao tác | Loại ca | Kết quả mong đợi | Trạng thái |
|---|---|---|:---:|---|:---:|
| `TC-UNIT-01` | Đổi đơn vị | `0.5 kg` → `g` | Hợp lệ | `500` | PASS (auto) |
| `TC-UNIT-02` | Đổi đơn vị | `2 qua` → `kg` | Ngoại lệ | Ném lỗi không tương thích | PASS (auto) |
| `TC-AI-01` | Parse JSON AI | JSON bọc ```` ```json ```` | Biên | Parse sạch mảng món ăn | PASS (auto) |
| `TC-AI-02` | Đối chiếu kho | Món cần `0.3 kg` cà chua, kho có `400 g` (còn 1 ngày) | Hợp lệ | Gắn cờ `usesExpiringItems`, đánh dấu đủ | PASS (auto) |
| `TC-AI-03` | Lọc dị ứng | Dị ứng `hải sản`, có món `Tôm rim tỏi` | Ngoại lệ | Loại bỏ hoàn toàn món chứa dị ứng | PASS (auto) |
| `TC-AI-04` | Fallback AI | Provider đang chọn ném timeout | Ngoại lệ | Chuyển sang `fallback_rule_based`, trả banner rõ ràng | PASS (auto) |
| `TC-INT-01` | Mua sắm → Kho → Trừ | Mua `500 g`, chuyển kho, dùng `0.2 kg` | Hợp lệ | Tồn kho `300 g`, có cả tx `purchase` & `consume` | PASS (PostgreSQL test) |
| `TC-INT-02` | Thực đơn → Nấu → AI | Dị ứng `hải sản`, provider giả trả món tôm và món trứng; kiểm tra tồn kho trước/sau | Hợp lệ / Ngoại lệ | Loại món tôm; giữ món trứng; không đổi lượng kho và không ghi tx | PASS (PostgreSQL test) |
| `TC-HTTP-01` | Hợp đồng đăng nhập route consume | Không có phiên đăng nhập | Ngoại lệ | HTTP `401 UNAUTHORIZED`; không gọi service | PASS (unit, Bun) |
| `TC-HTTP-02` | Validate quantity route consume | `quantity = 0` | Ngoại lệ | HTTP `400 VALIDATION_ERROR`; không gọi service | PASS (unit, Bun) |
| `TC-HTTP-03` | Gọi service từ route consume | User/hộ hợp lệ, `0.25 kg` và lý do | Hợp lệ | HTTP 200; service nhận ID từ auth context và dữ liệu đã parse | PASS (unit, Bun) |
| `TC-AUTH-01` | Quyền riêng tư ở service | User khác truy cập danh sách `isShared = false` | Ngoại lệ | Ném `AppError` có `statusCode=403`, `code=FORBIDDEN` | PASS (PostgreSQL test) |
| `TC-ERR-01` | Validate UUID | `parseUuid("not-a-uuid")` | Ngoại lệ | Ném `400 INVALID_ID` thay vì `500` | PASS (auto) |
| `TC-ERR-02` | Map lỗi PostgreSQL | `22P02` / `23505` / `23503` | Ngoại lệ | Trả HTTP `400` / `409` tiếng Việt | PASS (auto) |
| `TC-AI-05` | Alias dị ứng VN | Dị ứng `hải sản`, món `Canh chua tôm` không có `allergenTags` | Ngoại lệ | Loại bỏ chính xác nhờ từ điển alias tiếng Việt | PASS (auto) |
| `TC-AI-06` | Gộp nhiều lô AI | 2 lô cà chua (`200 g` + `0.3 kg`) + thiếu hành tây | Biên | Gộp đủ `500 g`, `matchRatio = 0.5`, gắn cờ sắp hết hạn | PASS (auto) |
| `TC-INT-03` | FIFO & dedup thông báo | 2 lô bí đỏ (`150 g` +1n, `400 g` +7n), nấu cần `300 g`, đồng thời gọi `syncExpiryNotifications` | Hợp lệ / Biên | Chỉ sinh 1 notification; trừ hết lô +1n (`consumed`) & còn `250 g` lô +7n | PASS (PostgreSQL test) |
| `TC-CAT-01` | Khớp danh mục nguyên liệu | Tra `Thịt băm`, `Tôm sú`, `ingredientId`, và nguyên liệu lạ | Hợp lệ / Biên | Khớp đúng `thit-gia-cam`, `thuy-hai-san`, fallback `do-kho-tinh-bot` | PASS (auto) |
| `TC-RL-01` | Rate limit AI | 2 yêu cầu hợp lệ trong 10s, yêu cầu thứ 3 vượt ngưỡng | Ngoại lệ | Cho phép 2, chặn thứ 3 kèm `retryAfterSeconds`, mở lại sau cửa sổ | PASS (auto) |
| `TC-REP-01` | Quy đổi khối lượng báo cáo | Trộn `g`, `kg`, `ml`, `qua` và `adjust` | Hợp lệ | Cộng gộp đúng `kg`, `lít`, `đv đếm` và tách riêng `adjust` | PASS (auto) |
| `TC-SSE-01` | SSE event bus mua sắm | Gửi event cho hộ `hh-1` và `hh-2`, sau đó unsubscribe | Hợp lệ / Cô lập | Chỉ subscriber `hh-1` nhận đúng event trước khi hủy đăng ký | PASS (auto) |
| `TC-INT-04` | Gộp mặt hàng mua sắm | Thêm `300 g` cà chua rồi thêm `0.2 kg` | Hợp lệ / Biên | Một dòng còn `500 g` | PASS (PostgreSQL test) |
| `TC-INT-05` | Cấu hình provider theo household | Thêm hai provider, chọn/bỏ chọn và xóa | Hợp lệ | Trạng thái chọn và danh sách provider khớp thao tác | PASS (PostgreSQL test) |
| `TC-INV-01` | Consume vượt tồn | Tồn `250 g`, thử trừ `0.3 kg` | Ngoại lệ | HTTP/service 400; giữ `250 g`; không ghi `consume` | PASS (PostgreSQL test) |
| `TC-INV-02` | Ghi nhận thực phẩm bỏ đi | Tồn `180 g`, đánh dấu hỏng | Hợp lệ | Quantity `0`, status `wasted`, tx `waste` ghi `180 g` | PASS (PostgreSQL test) |
| `TC-INV-03` | Điều chỉnh thủ công | Từ `100 g` lên `145 g` qua PATCH | Hợp lệ | Tồn `145 g`, tx `adjust` ghi delta `45 g` | PASS (PostgreSQL test) |
| `TC-INV-04` | Consume đồng thời | Hai request cùng trừ `200 g` từ `300 g` | Tranh chấp | Một request thành công, một nhận `INSUFFICIENT_QUANTITY`; còn `100 g` và một tx consume | PASS (PostgreSQL test) |
| `TC-AI-07` | Cache AI persistence | Gọi cùng context hai lần rồi cho cache hết hạn | Hợp lệ / Hết hạn | Lần hai trả `cache`; sau hết hạn gọi provider giả lại | PASS (PostgreSQL test) |
| `TC-AI-08` | Lỗi ghi AI cache và call log | Provider trả món hợp lệ, DB từ chối metadata dài vượt giới hạn cột | Lỗi persistence | Kết quả vẫn có `source=ai`; cache không được ghi và lỗi được log | PASS (PostgreSQL test) |
| `TC-AUTH-02` | Cô lập household ở Route Handler | PATCH item thuộc hộ khác | Ngoại lệ | HTTP `404 NOT_FOUND`; quantity không đổi và không có tx | PASS (PostgreSQL test) |
| `TC-E2E-01` | Journey mua sắm đến tiêu thụ | Tạo list, thêm Bí đỏ `500 g`, mua, nhập kho rồi dùng `100 g` | Luồng người dùng | Giao diện tủ lạnh hiển thị `400 g` | PASS (Playwright Chromium) |
| `TC-TESTDB-01` | Cô lập DB test | Thiếu URL, URL sai giao thức, DB tên thường, DB có hậu tố `_test` | Hợp lệ / Ngoại lệ | Chỉ chấp nhận PostgreSQL URL có tên DB đánh dấu test | Unit test |

## 3. Cách chạy và kết quả kiểm thử

- `bun run test` / `bun run test:unit`: unit test offline, không kết nối PostgreSQL hoặc provider AI.
- `bun run db:test:push` và `bun run db:test:seed`: chỉ chạy trên `TEST_DATABASE_URL` có tên database chứa `test`.
- `bun run test:integration`: chạy 12 flow trên PostgreSQL test; AI provider được giả lập.
- Kết quả lần chạy mới nhất: `bun run test:all` gồm **44 unit pass** và **12 integration pass**, 0 fail; `bun run typecheck`: **đạt**.
- `bun run test:e2e`: **1 journey pass** trên Chromium với PostgreSQL test; test dọn cả row tủ lạnh, list và transaction test tạo ra. Lần chạy cuối không còn cảnh báo `pg` về truy vấn đồng thời trên transaction client.
- Integration test chạy trên PostgreSQL 16 container tạm với database `di_cho_tien_loi_test`; schema và dữ liệu seed được tạo trong database riêng, AI provider giả lập.
- Regression concurrency thất bại 3/15 lần trước khi khóa row; sau khi khóa row, ca được lặp lại **15/15 lần đạt**.
- `bun run lint`: **chưa đạt**, còn 22 lỗi format CRLF đã được ghi nhận trước đó; Biome targeted check trên 12 file TS/JSON liên quan thay đổi **đạt**. Workflow CI hiện chạy typecheck và test, chưa chạy lint toàn repo.
- Workflow GitHub Actions có job riêng cho unit/typecheck, integration và browser E2E; phiên này xác nhận cục bộ, chưa có kết quả từ GitHub-hosted runner.
- `bun run build`: **đạt** khi dùng `NEXT_BUILD_DIR=.next-build-check` để tránh thư mục `.next` của dev server đang chạy; Next.js in cảnh báo cấu hình `AI_CONFIG_ENCRYPTION_KEY` mặc định trong môi trường build cục bộ.
- Bảng trên mô tả tiêu chí được tự động kiểm tra; trạng thái chạy mới nhất được ghi ở mục này để tránh nhầm test đã khai báo với test đã chạy.

## 4. Ghi nhận lỗi & Cách khắc phục (Bug Log)
| Mã lỗi | Mô tả | Nguyên nhân | Cách khắc phục |
|---|---|---|---|
| `BUG-01` | Tham gia nhóm gia đình (`/api/family/join`) nhưng vẫn thấy dữ liệu household cá nhân cũ | `getSessionUser()` chỉ query `.limit(1)` không `orderBy`, chưa có `activeHouseholdId` | Bổ sung `activeHouseholdId` đã ký HMAC trong session cookie, xác thực quyền thành viên trước khi áp dụng, fallback theo `joinedAt DESC` |
| `BUG-02` | `PATCH /api/fridge/[id]` sửa `quantity` làm lệch báo cáo tồn kho | Không ghi `inventory_transactions` khi điều chỉnh thủ công | Bọc `db.transaction`, tự ghi `txType: "adjust"` với `quantityDelta` và đồng bộ `status` |
| `BUG-03` | `PATCH /api/admin/users` có thể nhận body rỗng hoặc admin tự khóa chính mình | Thiếu guard `EMPTY_UPDATE`, `404`, và kiểm tra `body.id === auth.userId` | Bổ sung guard `EMPTY_UPDATE`, `NOT_FOUND`, `CANNOT_DISABLE_SELF`, `CANNOT_DEMOTE_SELF` |
| `BUG-04` | Danh sách mua sắm riêng tư (`isShared = false`) chưa được chặn ở backend | `ShoppingService` chỉ lọc theo `householdId` | Bổ sung kiểm tra `or(isShared = true, createdBy = userId)` và trả `403 FORBIDDEN` khi truy cập trái phép |
| `BUG-05` | Timeout ở `GeminiStrategy` vẫn để request HTTP chạy ngầm | `Promise.race` không hủy request bằng `AbortController` | Bổ sung `AbortController` + `abortSignal` + `clearTimeout` trong `finally`, tái sử dụng client và thêm `responseJsonSchema` |
| `BUG-06` | Sử dụng API Zod v3 cũ (`z.string().uuid()` / `.email()`) trên Zod v4 | Chưa nâng cấp syntax | Migrate toàn bộ 9 vị trí sang `z.uuid()` / `z.email()` |
| `BUG-07` | Dynamic routes `[id]` và lỗi PostgreSQL (`22P02`, `23503`, `23505`) trả `500` thay vì `400`/`409` | Thiếu validate UUID đầu vào và thiếu mapper lỗi PG trong `handleApiError` | Bổ sung `parseUuid()`, date regex query cho `/api/meal-plans`, map lỗi PG trong `src/lib/errors.ts` và áp dụng cho toàn bộ route động |
| `BUG-08` | `MealPlanService` bỏ qua tỷ lệ khẩu phần & không trừ FIFO qua nhiều lô | Dùng `find()` không `orderBy`, không nhân `entry.servings / recipe.servings`, thiếu row lock | Sắp xếp `expiryDate ASC`, bổ sung `.for("update")`, cộng dồn trừ nhiều lô và thêm `GET /api/meal-plans/entries/[entryId]/cook` để xem trước |
| `BUG-09` | `RecommendationPostProcessor` chỉ xét 1 lô, `matchRatio` lệch & thiếu alias dị ứng tiếng Việt | Dùng `find()` và kiểm chuỗi nguyên văn | Gộp nhiều lô quy đổi đơn vị, tính `matchRatio` theo tỷ lệ thực, thêm `ALLERGY_ALIASES` và word-boundary cho từ ngắn |
| `BUG-10` | `syncExpiryNotifications` có thể sinh thông báo trùng khi gọi đồng thời | Thiếu unique index DB | Thêm `uq_notifications_household_item_type` trong `src/db/schema.ts` và `.onConflictDoNothing()` |
| `BUG-11` | `member` có thể tự đổi `isShared` hoặc xóa danh sách của `owner`; `favorite` không check tồn tại | Thiếu kiểm tra creator/owner & existence check | Siết quyền `PATCH`/`DELETE` `shopping-lists/[id]` và kiểm tra `recipes` tồn tại trước khi toggle favorite |
| `BUG-12` | `register` chưa gắn `activeHouseholdId` vào cookie; `AUTH_SECRET` mặc định thiếu cảnh báo production | Bỏ qua tham số thứ 3 & thiếu warning | Truyền `created.household.id` vào `setSessionCookie` và thêm `console.warn` trong `src/lib/env.ts` khi chạy production |
| `BUG-13` | Thêm món shopping list phát cảnh báo `pg` về truy vấn chồng lấn trên transaction client | Bốn truy vấn dùng chung transaction được chạy bằng `Promise.all` | Chạy tuần tự các truy vấn trên transaction; E2E mua sắm xác nhận luồng vẫn đạt và cảnh báo biến mất |

## 5. Đánh giá khoảng trống còn lại

Đã đóng các lỗ hổng ưu tiên cao trong lượt này: kiểm tra HTTP/auth/schema trên một Route Handler đại diện; xác minh từ chối consume quá lượng, ghi transaction `waste`/`adjust`, cô lập household và cache hit/hết hạn. Test đồng thời phát hiện race condition thật trong `consume`; service hiện khóa row tồn kho trước khi tính và cập nhật.

1. **HTTP/API:** mới kiểm tra trực tiếp route consume và route PATCH tủ lạnh. Chưa phủ HTTP status/body cho route phân quyền admin/owner hoặc tất cả 50 route. Chỉ thêm test khi có thay đổi ở nhóm hợp đồng đó, chọn ca đại diện theo rủi ro.
2. **Browser E2E:** đã có một journey UI–API cốt lõi chạy bằng Chromium. Chưa kiểm thử mọi màn hình hoặc mọi browser engine; chỉ mở rộng khi có hành vi quan trọng mà unit/integration chưa chứng minh được.
3. **Bảo trì test:** `tests/core.test.ts` còn 13 nhóm trong một file 973 dòng. File route mới được tách theo domain; chưa cần di chuyển suite cũ nếu không sửa các nhóm đó.
4. **Coverage:** repo chưa xuất báo cáo coverage và chưa có ngưỡng phần trăm. Không cần đặt ngưỡng để bổ sung test; nếu sau này cần báo cáo, dùng nó để tìm vùng rủi ro thay vì chạy theo coverage.
