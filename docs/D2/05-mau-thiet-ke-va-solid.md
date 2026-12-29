# D2.5 — Mẫu thiết kế (Design Patterns) & Nguyên lý SOLID

## 1. Các Design Patterns áp dụng

| Pattern | Vị trí trong code | Mục đích & Lợi ích cụ thể |
|---|---|---|
| **Service Layer & Data Layer (Drizzle)** | `src/modules/*/service.ts` + `src/db/schema.ts` | Tập trung quy tắc nghiệp vụ (chuyển đồ đã mua vào kho trong transaction, tính nguyên liệu thiếu, quy đổi đơn vị, trừ tồn kho FIFO) tách khỏi Next.js Route Handlers. Thiết kế ban đầu dự kiến tách thêm `repository.ts`, nhưng đã tinh gọn gọi Drizzle trực tiếp trong `service.ts` để tránh lớp trung gian mỏng thừa. |
| **Facade Pattern** | `src/services/ai/facade.ts` (`MealRecommendationFacade`) | Che giấu sự phức tạp của luồng AI (xây prompt, hash cache, gọi Gemini, validate schema, đối chiếu kho, lọc dị ứng, fallback, ghi log) sau một phương thức duy nhất `getRecommendations()`. |
| **Strategy Pattern** | `src/services/ai/strategies/*` (`IRecommendationStrategy`) | Hoán đổi linh hoạt giữa `GeminiStrategy` (LLM) và `RuleBasedFallbackStrategy` (thuật toán khớp công thức trên DB) mà không sửa code ở lớp gọi. |
| **Service Layer Pattern** | `src/modules/*/service.ts` | Tập trung quy tắc nghiệp vụ (chuyển đồ đã mua vào kho trong transaction, tính nguyên liệu thiếu, quy đổi đơn vị, trừ tồn kho) tách khỏi Next.js Route Handlers. |
| **Scheduled Check / Observer** | `src/modules/notifications/service.ts` | Phát hiện thực phẩm sắp hết hạn (≤ 3 ngày) và phát sinh bản ghi thông báo cho nhóm gia đình mà không lặp trùng cùng một lô thực phẩm. |

---

## 2. Tuân thủ 5 nguyên lý SOLID

| Nguyên lý | Cách áp dụng trong dự án |
|---|---|
| **S — Single Responsibility Principle** | Tách rõ: Route Handler chỉ lo HTTP/auth/validation; `Service` lo nghiệp vụ; `Repository` lo truy vấn DB; `PromptBuilder` lo dựng prompt; `PostProcessor` lo hậu xử lý & lọc dị ứng. |
| **O — Open/Closed Principle** | Khi cần thêm nhà cung cấp AI mới (ví dụ OpenAI, Ollama) hoặc thuật toán xếp hạng khác, chỉ cần thêm class mới implement `IRecommendationStrategy` mà không phải sửa `RecommendationPostProcessor` hay API Controller. |
| **L — Liskov Substitution Principle** | `GeminiStrategy` và `RuleBasedFallbackStrategy` đều tuân thủ cùng hợp đồng `IRecommendationStrategy` (cùng nhận `RecommendationContext`, trả về `Promise<RawMealSuggestion[]>`) nên thay thế được cho nhau trong `MealRecommendationFacade`. |
| **I — Interface Segregation Principle** | Các interface repository và strategy nhỏ gọn, đúng phạm vi từng module (`ShoppingRepository`, `FridgeRepository`, `RecipeRepository`, `AiCacheRepository`), tránh một `DatabaseRepository` khổng lồ. |
| **D — Dependency Inversion Principle** | `MealRecommendationFacade` phụ thuộc vào abstraction `IRecommendationStrategy`, và các `Service` có thể nhận repository/converter qua constructor injection để dễ mock khi viết unit test ở D4. |
