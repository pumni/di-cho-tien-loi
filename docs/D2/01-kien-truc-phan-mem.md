# D2.1 — Kiến trúc phần mềm

## 1. Lựa chọn kiểu kiến trúc

Hệ thống sử dụng **Layered Architecture (Kiến trúc phân lớp)** triển khai theo mô hình **Client–Server (Modular Monolith)** trên **Next.js (App Router) + Bun + PostgreSQL**.

### Lý do lựa chọn (phù hợp solo developer & đúng yêu cầu môn học)
- **Tách biệt mối quan tâm rõ ràng (Separation of Concerns):** Presentation (`app/`, `components/`), API Controller (`app/api/`), Business Logic (`modules/*/service.ts`), Data Layer (`db/schema.ts` + Drizzle ORM — tinh gọn không tạo thêm file `repository.ts` mỏng để tránh boilerplate cho solo developer), và AI Integration (`services/ai/`).
- **Tối ưu chi phí vận hành 1 người:** Dùng chung một codebase TypeScript/Next.js với type safety xuyên suốt từ schema DB (Drizzle) đến API (Zod) và UI.
- **Sẵn sàng mở rộng:** Các module được cô lập theo domain nên về sau có thể tách AI service hoặc thêm WebSocket worker mà không phải viết lại logic cốt lõi.

---

## 2. Sơ đồ kiến trúc tổng thể

```mermaid
flowchart TB
    Browser["🌐 Trình duyệt (Desktop / Mobile)<br/>Tailwind CSS + shadcn/ui (Base UI)"]

    subgraph NextApp["Next.js App Router (Bun Runtime)"]
        direction TB
        UI["Presentation Layer<br/>src/app/(app)/*, src/app/(admin)/*, src/components/*"]
        API["Controller / Route Handler Layer<br/>src/app/api/**<br/>(Auth Guard, RBAC, Zod Validation)"]
        SVC["Service / Business Logic Layer<br/>src/modules/*/service.ts<br/>(Shopping, Fridge, MealPlan, Recipe, Report, Admin, Notification)"]
        AIFacade["AI Subsystem (Facade Pattern)<br/>src/services/ai/facade.ts<br/>• Prompt Builder • Cache • Post-Processor<br/>• Allergy Hard Filter • Inventory Matcher"]
        AIConfig["AI Config Service + Provider Factory<br/>custom provider list + one active selection"]
        StratGemini["GeminiStrategy<br/>(@google/genai)"]
        StratCompat["OpenAICompatibleStrategy<br/>(user endpoint + JSON API key)"]
        StratRule["RuleBasedFallbackStrategy<br/>(PostgreSQL Recipe Match)"]
        REPO["Repository / Data Access Layer<br/>src/modules/*/repository.ts<br/>(Drizzle ORM)"]
    end

    PG[("🐘 PostgreSQL<br/>(3NF Schema)")]
    GeminiAPI["🤖 Google Gemini API<br/>(External LLM Service)"]
    CompatibleAPI["🤖 User-configured OpenAI-compatible endpoint"]

    Browser <-->|"HTTP / Cookies (HTTP-only)"| UI
    Browser <-->|"REST JSON"| API
    UI --> SVC
    API --> SVC
    SVC --> REPO
    SVC --> AIFacade
    API --> AIConfig
    AIConfig --> PG
    AIConfig --> AIFacade
    AIFacade --> StratGemini
    AIFacade --> StratCompat
    AIFacade --> StratRule
    StratGemini <-->|"HTTPS / JSON (timeout 15s)"| GeminiAPI
    StratCompat <-->|"HTTPS / JSON (timeout 15s, SSRF-safe)"| CompatibleAPI
    StratRule --> REPO
    REPO <-->|"SQL / Transactions"| PG
```

---

## 3. Vị trí thành phần AI trong kiến trúc

Thành phần AI **không được gọi trực tiếp từ UI hoặc Route Handler**, mà nằm gọn phía sau `MealRecommendationFacade`:

1. **Nhận ngữ cảnh đã chuẩn hóa** từ `MealRecommendationService` (thực phẩm còn hạn, cờ `isExpiringSoon`, dị ứng cứng, khẩu vị, số khẩu phần, thời gian nấu).
2. **Kiểm tra cache** trong bảng `ai_recommendation_cache` theo `context_hash` (SHA-256).
3. **Điều phối provider:** `ai-config/service.ts` giải mã cấu hình cấp hộ và chỉ trả strategy đang được chọn. Khi chưa chọn provider custom, dùng Gemini của ứng dụng; khi provider đang chọn lỗi, chuyển sang `RuleBasedFallbackStrategy`.
4. **Hậu xử lý bắt buộc (Post-Processing):**
   - Đối chiếu từng nguyên liệu trong món gợi ý với bảng `fridge_items` thực tế trong PostgreSQL để phân loại chính xác `availableIngredients` / `missingIngredients`.
   - Chạy bộ lọc **dị ứng cứng** để loại bỏ món vi phạm.
5. **Ghi log vận hành** vào bảng `ai_call_logs` (`source = ai | cache | fallback_rule_based`, provider/model, độ trễ và mã lỗi đã chuẩn hóa).
6. **Không tự động thay đổi dữ liệu nghiệp vụ:** mọi hành động thêm vào thực đơn, tạo danh sách mua, hoặc trừ kho đều chờ người dùng xác nhận (**Human-in-the-loop**).

---

## 4. Cấu trúc thư mục dự kiến (`src/`)

```text
src/
├── app/
│   ├── (auth)/                   # /login, /register
│   ├── (app)/                    # /dashboard, /shopping, /fridge, /recipes, /meal-plan, /ai-suggest, /reports, /family, /settings
│   ├── (admin)/                  # /admin (users, categories, units, recipes, logs)
│   └── api/                      # REST API Route Handlers
├── components/
│   ├── ui/                       # shadcn/ui (Base UI primitives)
│   ├── layout/                   # Sidebar, MobileNav, Header, NotificationBell
│   └── shared/                   # StatusBadge, EmptyState, ConfirmDialog
├── db/
│   ├── schema.ts                 # Drizzle ORM schema (3NF PostgreSQL)
│   ├── index.ts                  # PostgreSQL pool & db client
│   └── seed.ts                   # Dữ liệu mẫu (admin, categories, units, conversions, recipes)
├── lib/
│   ├── env.ts                    # Zod env validation
│   ├── auth.ts                   # Password hashing, session cookie, RBAC helpers
│   ├── units.ts                  # Unit conversion helper (g <-> kg, ml <-> l)
│   ├── errors.ts                 # AppError & unified API error responder
│   └── utils.ts                  # cn() helper, format date/qty
├── modules/
│   ├── auth/                     # service.ts, repository.ts, schema.ts
│   ├── family/                   # service.ts, repository.ts, schema.ts
│   ├── shopping/                 # service.ts, repository.ts, schema.ts
│   ├── fridge/                   # service.ts, repository.ts, schema.ts
│   ├── recipes/                  # service.ts, repository.ts, schema.ts
│   ├── meal-plan/                # service.ts, repository.ts, schema.ts
│   ├── reports/                  # service.ts, repository.ts
│   ├── notifications/            # service.ts, repository.ts
│   ├── ai-config/                # household provider settings, key encryption & strategy resolution
│   └── admin/                    # service.ts, repository.ts, schema.ts
└── services/
    └── ai/
        ├── types.ts              # Input/Output DTOs & Strategy interface
        ├── facade.ts             # MealRecommendationFacade
        ├── post-processor.ts     # Schema check, inventory matching, allergy filter
        ├── prompt-builder.ts     # System & user prompt template
        ├── provider-factory.ts   # Gemini / OpenAI-compatible strategy factory
        ├── provider-errors.ts    # Safe provider error codes/messages
        └── strategies/
            ├── gemini.strategy.ts
            ├── openai-compatible.strategy.ts
            └── rule-based.strategy.ts
```
