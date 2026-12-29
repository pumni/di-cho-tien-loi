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

## Lệnh hữu ích

```bash
bun run typecheck   # Kiểm tra TypeScript 7 strict
bun run lint        # Kiểm tra lint, format & Tailwind class order (Biome 2)
bun run format      # Định dạng code tự động (Biome 2)
bun run check       # Chạy typecheck + lint
bun test            # Chạy unit & integration test (tự skip integration nếu không có DB)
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
