# Đi Chợ Tiện Lợi — Smart Grocery, Fridge & Meal Planning

Ứng dụng web fullstack hỗ trợ lập danh sách mua sắm gia đình, quản lý thực phẩm tủ lạnh (cảnh báo hạn dùng trước 3 ngày), lên kế hoạch bữa ăn tuần, **gợi ý món ăn bằng provider AI cấu hình theo hộ** (Gemini mặc định, BYOK Gemini/OpenAI-compatible, hậu xử lý tồn kho, lọc dị ứng cứng và fallback rule-based) cùng báo cáo giảm lãng phí.

## Tech Stack

- **Runtime / Package Manager:** Bun + TypeScript 7
- **Lint / Format:** Biome 2 (`biome.json`)
- **Framework:** Next.js 16 (App Router, Turbopack)
- **UI:** Tailwind CSS v4 + shadcn/ui (Base UI, `base-nova`) + Lucide Icons + Recharts 3
- **Database:** PostgreSQL 16 + Drizzle ORM (lược đồ chuẩn hóa 3NF)
- **AI:** Google Gemini (`@google/genai` v3), household BYOK OpenAI-compatible endpoint và Rule-based Fallback Strategy

## Hướng dẫn cài đặt & chạy nhanh

### 1. Cài đặt dependencies

```bash
bun install
```

### 2. Tạo file cấu hình `.env`

Sao chép từ tệp mẫu:

```bash
cp .env.example .env
```
Cập nhật các biến quan trọng trong `.env`:

- `DATABASE_URL`: chuỗi kết nối PostgreSQL
- `AUTH_SECRET`: chuỗi bí mật ngẫu nhiên (≥ 32 ký tự)
- `GEMINI_API_KEY`: API key Google Gemini (để trống nếu muốn thử nghiệm chế độ **Rule-based Fallback**)
- `AI_CONFIG_ENCRYPTION_KEY`: khóa ngẫu nhiên riêng (ít nhất 32 ký tự) để mã hóa provider key BYOK trong PostgreSQL; production bắt buộc thay giá trị dev mặc định.

### 3. Khởi động PostgreSQL (qua Docker Compose)

```bash
docker compose up -d
```

### 4. Đẩy lược đồ CSDL & nạp dữ liệu mẫu (seed)

```bash
bun run db:push
bun run db:seed
```

Tài khoản mẫu sau khi seed:

| Vai trò             | Email                       | Mật khẩu    |
| ------------------- | --------------------------- | ----------- |
| Owner (Chủ hộ)      | `demo@dichotienloi.local`   | `Demo@123`  |
| Member (Thành viên) | `member@dichotienloi.local` | `Demo@123`  |
| Admin (Quản trị)    | `admin@dichotienloi.local`  | `Admin@123` |

### 5. Chạy ứng dụng

```bash
bun run dev
```
Mở trình duyệt tại `http://localhost:3000`.

### Chạy integration test

Integration test dùng một PostgreSQL database riêng có tên chứa thành phần `test`. Không đặt
`TEST_DATABASE_URL` trỏ vào database phát triển hoặc production. Với PostgreSQL từ Docker Compose,
tạo database test một lần. `bun run db:test:push` yêu cầu xác nhận khi chạy tương tác. CI đặt
`TEST_DATABASE_AUTO_APPROVE_SCHEMA=true` chỉ cho PostgreSQL service tạm để Drizzle tự xác nhận
các câu lệnh schema:

```powershell
docker compose exec postgres createdb -U postgres di_cho_tien_loi_test
$env:TEST_DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/di_cho_tien_loi_test"
bun run db:test:push
bun run db:test:seed
bun run test:integration
```

`bun run test` chỉ chạy unit test và không cần PostgreSQL hay API key. Integration test dùng provider
AI giả để kiểm tra hậu xử lý một cách ổn định; lệnh này không gọi dịch vụ AI bên ngoài.

### Chạy browser E2E

Browser E2E dùng Chromium và database test riêng. Cài browser một lần, sau đó tạo schema/seed và
chạy journey mua sắm → nhập tủ lạnh → ghi nhận đã sử dụng:

```powershell
bun x --bun playwright install chromium
$env:TEST_DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/di_cho_tien_loi_test"
bun run db:test:push
bun run db:test:seed
bun run test:e2e
```

`test:e2e` khởi động Next.js ở cổng `3100`. Test dọn list và thực phẩm do nó tạo sau lượt chạy.
Lệnh này tách khỏi `test:all` để suite unit/integration không phải khởi động browser.

## Chạy bản thử công khai trên Vercel + Supabase

1. Tạo một Supabase project riêng cho dữ liệu thử nghiệm. Không trỏ bản thử vào database có dữ liệu thật.
2. Lấy connection string **Transaction pooler** trong Supabase và đặt thành `DATABASE_URL` trên Vercel.
   Ứng dụng dùng pool tối đa 1 kết nối cho mỗi instance production để phù hợp với môi trường serverless.
3. Trước khi deploy, khởi tạo schema và dữ liệu mẫu trên database test bằng `bun run db:push` và
   `bun run db:seed`. `drizzle.config.ts` hiện đọc `DATABASE_URL`; khi chạy hai lệnh này ở local,
   tạm dùng connection string **Session pooler** hoặc direct connection rồi đặt lại URL Transaction
   pooler trong Vercel.
4. Cấu hình thêm các biến trên Vercel: `AUTH_SECRET` (ngẫu nhiên, ít nhất 32 ký tự),
   `AI_CONFIG_ENCRYPTION_KEY` (một khóa ngẫu nhiên riêng, ít nhất 32 ký tự), và
   `NEXT_PUBLIC_APP_URL` (URL deployment). `GEMINI_API_KEY` là tùy chọn. Không đặt `DATABASE_URL`,
   `AUTH_SECRET`, hoặc khóa mã hóa dưới tên biến `NEXT_PUBLIC_*`.
5. Import repo vào Vercel và chia sẻ URL deployment. Không cần `vercel.json` riêng cho Next.js.

Seed được giữ nguyên, gồm tài khoản admin `admin@dichotienloi.local` / `Admin@123` và mã mời
`DEMO2026`. Chỉ dùng database test có thể xóa và không nhập dữ liệu cá nhân vào bản thử công khai.

## Lệnh hữu ích

```bash
bun run typecheck   # Kiểm tra TypeScript 7 strict
bun run lint        # Kiểm tra lint, format & Tailwind class order (Biome 2)
bun run format      # Định dạng code tự động (Biome 2)
bun run check       # Chạy typecheck + lint
bun run test        # Unit test offline, không cần DB hoặc API key
bun run test:unit   # Unit test offline, không cần DB hoặc API key
bun run test:integration # Integration test, cần TEST_DATABASE_URL riêng có tên chứa test
bun run test:integration -- -t "Flow 3" # Chỉ chạy flow có tên khớp
bun run test:all    # Unit + integration; cần PostgreSQL test đã push schema và seed
bun run test:e2e    # Một journey trình duyệt Chromium; cần PostgreSQL test đã seed
bun run db:test:push # Push schema vào DB test đã chọn
bun run db:test:seed # Seed dữ liệu vào DB test đã chọn
bun run build       # Build production Next.js
```

## Triển khai bằng Docker (bonus)

Build và chạy container ứng dụng (yêu cầu PostgreSQL đang chạy):

```bash
docker build -t di-cho-tien-loi .
docker run --rm -p 3000:3000 --env-file .env di-cho-tien-loi
```

## Bộ tài liệu dự án (D1–D6)

- [D1 — Đặc tả yêu cầu & Phân tích](./docs/D1/00-tong-quan-du-an.md)
- [D2 — Thiết kế hệ thống](./docs/D2/01-kien-truc-phan-mem.md)
- [D4 — Kế hoạch kiểm thử & Kết quả](./docs/D4/test-plan-va-ket-qua.md)
- [D5 — Hướng dẫn sử dụng](./docs/D5/huong-dan-su-dung.md)
- [D6 — AI Feature Report](./docs/D6/bao-cao-ai-feature.md)
