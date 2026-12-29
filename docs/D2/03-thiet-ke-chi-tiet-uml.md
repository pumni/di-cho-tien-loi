# D2.3 — Thiết kế chi tiết (Package, Class & Sequence Diagrams)

## 1. Package Diagram

```mermaid
flowchart LR
    subgraph App["app (Presentation & API)"]
        Pages["app/(app)/*, app/(admin)/*"]
        Routes["app/api/**"]
    end

    subgraph Modules["modules (Domain Layer)"]
        Auth["auth"]
        Family["family"]
        Shopping["shopping"]
        Fridge["fridge"]
        Recipes["recipes"]
        MealPlan["meal-plan"]
        Reports["reports"]
        Notif["notifications"]
        Admin["admin"]
    end

    subgraph AI["services/ai"]
        Facade["MealRecommendationFacade"]
        Post["PostProcessor"]
        Prompt["PromptBuilder"]
        Gemini["GeminiStrategy"]
        Compat["OpenAICompatibleStrategy"]
        Rule["RuleBasedFallbackStrategy"]
    end

    subgraph Config["modules/ai-config"]
        ConfigSvc["Household provider config service"]
        Factory["Provider strategy factory"]
    end

    subgraph Core["lib & db"]
        Lib["lib (auth, units, errors, env)"]
        DB["db (Drizzle schema + PostgreSQL)"]
    end

    Pages --> Routes
    Routes --> Modules
    Shopping --> Fridge
    MealPlan --> Fridge
    MealPlan --> Shopping
    MealPlan --> Facade
    Facade --> Prompt
    Facade --> Post
    Facade --> Gemini
    Facade --> Compat
    Facade --> Rule
    Routes --> ConfigSvc
    ConfigSvc --> Factory
    Factory --> Gemini
    Factory --> Compat
    Rule --> Recipes
    Post --> Fridge
    Modules --> Lib
    Modules --> DB
    Facade --> DB
```

---

## 2. Class Diagram (Các lớp cốt lõi & AI Subsystem)

```mermaid
classDiagram
    class ShoppingService {
        -shoppingRepo: ShoppingRepository
        -fridgeRepo: FridgeRepository
        +createList(input, actor) ShoppingList
        +toggleItemPurchased(itemId, isPurchased, actor) ShoppingListItem
        +movePurchasedToFridge(listId, itemsWithMeta, actor) MoveResult
    }

    class FridgeService {
        -fridgeRepo: FridgeRepository
        -unitConverter: UnitConverter
        -notifService: NotificationService
        +listItems(householdId, filters) FridgeItem[]
        +consumeItem(itemId, qty, unitCode, actor) FridgeItem
        +markWasted(itemId, reason, actor) FridgeItem
        +checkExpiringSoon(householdId, days) Notification[]
    }

    class MealPlanService {
        -mealPlanRepo: MealPlanRepository
        -fridgeRepo: FridgeRepository
        -shoppingService: ShoppingService
        +computeMissingIngredients(planId, householdId) MissingIngredient[]
        +createShoppingListFromMissing(planId, selectedItems, actor) ShoppingList
        +markEntryCooked(entryId, actor) CookResult
    }

    class IRecommendationStrategy {
        <<interface>>
        +metadata: ProviderMetadata
        +recommend(context: RecommendationContext) Promise~RawMealSuggestion[]~
    }

    class GeminiStrategy {
        -apiKey: string
        -model: string
        -timeoutMs: number
        +metadata: ProviderMetadata
        +recommend(context: RecommendationContext) Promise~RawMealSuggestion[]~
    }

    class OpenAICompatibleStrategy {
        -baseUrl: string
        -apiKey: string
        -model: string
        +metadata: ProviderMetadata
        +recommend(context: RecommendationContext) Promise~RawMealSuggestion[]~
    }

    class RuleBasedFallbackStrategy {
        -recipeRepo: RecipeRepository
        -unitConverter: UnitConverter
        +recommend(context: RecommendationContext) Promise~RawMealSuggestion[]~
    }

    class MealRecommendationFacade {
        -strategies: IRecommendationStrategy[]
        -fallbackStrategy: RecommendationGenerator
        -postProcessor: RecommendationPostProcessor
        -cacheRepo: AiCacheRepository
        -logRepo: AiLogRepository
        +getRecommendations(householdId, userId, options) Promise~RecommendationResult~
    }

    class RecommendationPostProcessor {
        -unitConverter: UnitConverter
        +validateSchema(raw: unknown) RawMealSuggestion[]
        +matchWithFridge(suggestions, fridgeItems) VerifiedSuggestion[]
        +filterAllergies(suggestions, allergies) VerifiedSuggestion[]
    }

    class UnitConverter {
        +canConvert(fromCode, toCode) boolean
        +convert(qty, fromCode, toCode) number
    }

    IRecommendationStrategy <|.. GeminiStrategy
    IRecommendationStrategy <|.. OpenAICompatibleStrategy
    MealRecommendationFacade --> IRecommendationStrategy : delegates
    MealRecommendationFacade --> RecommendationPostProcessor : verifies
    FridgeService --> UnitConverter : uses
    MealPlanService --> ShoppingService : uses
    MealPlanService --> FridgeService : uses
    RecommendationPostProcessor --> UnitConverter : uses
```

---

## 3. Sequence Diagrams

### 3.1. Chuyển mặt hàng đã mua vào tủ lạnh (Transaction)

```mermaid
sequenceDiagram
    actor U as Người dùng
    participant UI as Shopping UI
    participant API as POST /api/shopping-lists/:id/move-to-fridge
    participant Svc as ShoppingService
    participant DB as PostgreSQL

    U->>UI: Chọn "Chuyển vào tủ lạnh" + nhập hạn dùng & vị trí
    UI->>API: Gửi payload danh sách itemId + expiryDate + location
    API->>API: Auth Guard + RBAC + Zod validate
    API->>Svc: movePurchasedToFridge(listId, items, actor)
    Svc->>DB: BEGIN TRANSACTION
    loop Mỗi mặt hàng hợp lệ
        Svc->>DB: INSERT INTO fridge_items
        Svc->>DB: UPDATE shopping_list_items SET moved_to_fridge = true
        Svc->>DB: INSERT INTO inventory_transactions (tx_type='purchase')
    end
    alt Thành công
        Svc->>DB: COMMIT
        Svc-->>API: MoveResult (createdItems)
        API-->>UI: 200 OK
        UI-->>U: Thông báo chuyển kho thành công
    else Lỗi giữa chừng
        Svc->>DB: ROLLBACK
        Svc-->>API: AppError
        API-->>UI: 500 / 400 Error
        UI-->>U: Giữ nguyên trạng thái & báo thử lại
    end
```

### 3.2. Gợi ý món ăn AI (Cache + BYOK providers + Post-Processing + Fallback)

```mermaid
sequenceDiagram
    actor U as Người dùng
    participant UI as AI Suggest UI
    participant API as POST /api/ai/recommendations
    participant Facade as MealRecommendationFacade
    participant Cache as ai_recommendation_cache
    participant Config as AI Config Service
    participant Selected as Selected provider (app Gemini or custom)
    participant Rule as RuleBasedFallbackStrategy
    participant Post as PostProcessor
    participant DB as PostgreSQL

    U->>UI: Chọn ràng buộc & bấm "Gợi ý món ăn"
    UI->>API: Gửi request (forceRefresh, khẩu vị, dị ứng, thời gian)
    API->>Config: resolveHouseholdStrategy(householdId)
    Config->>DB: Đọc active selection và giải mã key phía server
    Config-->>API: Provider đang chọn hoặc Gemini mặc định
    API->>Facade: getRecommendations(householdId, userId, options)
    Facade->>DB: Lấy fridge_items (active) + user_preferences
    Facade->>Facade: Tạo contextHash (SHA-256)

    alt Cache hit & !forceRefresh
        Facade->>Cache: Lấy payload còn hạn
        Cache-->>Facade: cached result
        Facade->>DB: INSERT ai_call_logs (source='cache')
        Facade-->>API: RecommendationResult (source='cache')
    else Gọi provider đang chọn
        Facade->>Selected: recommend(context)
        alt Provider trả JSON hợp lệ
            Selected-->>Facade: RawMealSuggestion[]
            Facade->>Post: validateSchema + matchWithFridge + filterAllergies
            Post-->>Facade: VerifiedSuggestion[]
            Facade->>Cache: Lưu cache (TTL 20 phút, gắn provider/model)
            Facade->>DB: INSERT ai_call_logs (source='ai', provider/model)
            Facade-->>API: RecommendationResult (source='ai', provider metadata)
        else Provider lỗi / timeout / hết quota / JSON hỏng
            Selected-->>Facade: Error code đã chuẩn hóa
            Facade->>Rule: recommend(context)
            Rule->>DB: Truy vấn recipes + recipe_ingredients
            Rule-->>Facade: RawMealSuggestion[]
            Facade->>Post: matchWithFridge + filterAllergies
            Post-->>Facade: VerifiedSuggestion[]
            Facade->>DB: INSERT ai_call_logs (source='fallback_rule_based', error_code)
            Facade-->>API: RecommendationResult (source='fallback_rule_based', notice)
        end
    end

    API-->>UI: 200 OK + danh sách món (đang có / cần mua)
    UI-->>U: Hiển thị kết quả + nút xác nhận (Human-in-the-loop)
```

### 3.3. Đánh dấu "Đã nấu" trong thực đơn & trừ tồn kho

```mermaid
sequenceDiagram
    actor U as Người dùng
    participant UI as Meal Plan UI
    participant API as POST /api/meal-plans/entries/:entryId/cook
    participant Svc as MealPlanService
    participant DB as PostgreSQL

    U->>UI: Bấm "Đã nấu" & xác nhận lượng nguyên liệu sẽ trừ
    UI->>API: Gửi payload confirmations (ingredientId, fridgeItemId, qty, unit)
    API->>Svc: markEntryCooked(entryId, confirmations, actor)
    Svc->>DB: BEGIN TRANSACTION
    loop Từng nguyên liệu xác nhận
        Svc->>DB: SELECT fridge_items FOR UPDATE
        Svc->>Svc: Quy đổi đơn vị & kiểm tra tồn kho >= lượng trừ
        Svc->>DB: UPDATE fridge_items SET quantity = newQty (hoặc status='consumed')
        Svc->>DB: INSERT inventory_transactions (tx_type='consume')
    end
    Svc->>DB: UPDATE meal_plan_entries SET is_cooked=true, cooked_at=now()
    Svc->>DB: UPDATE recipes SET cook_count = cook_count + 1
    Svc->>DB: COMMIT
    Svc-->>API: CookResult
    API-->>UI: 200 OK
    UI-->>U: Cập nhật trạng thái "Đã nấu" & tồn kho mới
```
