# D2.2 — Thiết kế cơ sở dữ liệu (PostgreSQL — 3NF)

## 1. Sơ đồ ERD

```mermaid
erDiagram
    users ||--o| user_preferences : has
    users ||--o{ household_members : joins
    households ||--o{ household_members : contains
    households ||--o{ household_invites : issues

    food_categories ||--o{ ingredients : classifies
    food_categories ||--o{ shopping_list_items : categorizes
    food_categories ||--o{ fridge_items : categorizes

    units ||--o{ unit_conversions : from_unit
    units ||--o{ unit_conversions : to_unit
    units ||--o{ ingredients : default_unit
    units ||--o{ shopping_list_items : uses
    units ||--o{ fridge_items : uses
    units ||--o{ recipe_ingredients : uses

    households ||--o{ shopping_lists : owns
    shopping_lists ||--o{ shopping_list_items : contains
    ingredients ||--o{ shopping_list_items : references

    households ||--o{ fridge_items : stores
    ingredients ||--o{ fridge_items : references
    fridge_items ||--o{ inventory_transactions : logs

    recipes ||--o{ recipe_ingredients : requires
    ingredients ||--o{ recipe_ingredients : used_in
    users ||--o{ favorite_recipes : saves
    recipes ||--o{ favorite_recipes : saved_by

    households ||--o{ meal_plans : schedules
    meal_plans ||--o{ meal_plan_entries : includes
    recipes ||--o{ meal_plan_entries : assigned_to

    households ||--o{ notifications : receives
    households ||--o{ household_ai_providers : configures
    households ||--o| household_ai_provider_selection : selects
    household_ai_providers o|--o{ household_ai_provider_selection : active_provider
    households ||--o{ ai_recommendation_cache : caches
    households ||--o{ ai_call_logs : tracks
    users o|--o{ household_ai_providers : configures

    users {
        uuid id PK
        varchar email UK
        varchar full_name
        text password_hash
        varchar role "owner|member|admin"
        boolean is_active
        timestamp created_at
    }

    user_preferences {
        uuid user_id PK,FK
        text[] favorite_cuisines
        text[] allergies
        varchar diet_type
        int default_servings
        timestamp updated_at
    }

    households {
        uuid id PK
        varchar name
        uuid owner_id FK
        timestamp created_at
    }

    household_members {
        uuid household_id PK,FK
        uuid user_id PK,FK
        varchar role "owner|member"
        timestamp joined_at
    }

    household_invites {
        uuid id PK
        uuid household_id FK
        varchar code UK
        timestamp expires_at
        uuid created_by FK
    }

    food_categories {
        uuid id PK
        varchar name UK
        varchar slug UK
        text storage_tip
        int default_shelf_life_days
    }

    units {
        uuid id PK
        varchar code UK "g|kg|ml|l|qua|bo|goi|hop|muong"
        varchar label
        varchar dimension "mass|volume|count"
    }

    unit_conversions {
        uuid from_unit_id PK,FK
        uuid to_unit_id PK,FK
        numeric factor
    }

    ingredients {
        uuid id PK
        varchar name UK
        varchar normalized_name UK
        uuid category_id FK
        uuid default_unit_id FK
        text[] aliases
        boolean is_verified
    }

    shopping_lists {
        uuid id PK
        uuid household_id FK
        varchar title
        varchar period_type "daily|weekly"
        date target_date
        boolean is_shared
        uuid created_by FK
        timestamp created_at
    }

    shopping_list_items {
        uuid id PK
        uuid list_id FK
        uuid ingredient_id FK
        varchar item_name
        uuid category_id FK
        numeric quantity
        uuid unit_id FK
        boolean is_purchased
        boolean moved_to_fridge
        uuid assigned_to FK
        varchar note
        timestamp purchased_at
    }

    fridge_items {
        uuid id PK
        uuid household_id FK
        uuid ingredient_id FK
        varchar item_name
        uuid category_id FK
        numeric quantity
        uuid unit_id FK
        varchar storage_location "cooler|freezer|pantry"
        date purchased_date
        date expiry_date
        varchar status "active|consumed|wasted"
        timestamp created_at
    }

    inventory_transactions {
        uuid id PK
        uuid household_id FK
        uuid fridge_item_id FK
        uuid ingredient_id FK
        varchar tx_type "purchase|consume|waste|adjust"
        numeric quantity_delta
        uuid unit_id FK
        uuid actor_id FK
        varchar reason
        timestamp occurred_at
    }

    recipes {
        uuid id PK
        varchar title
        text description
        text instructions
        int prep_minutes
        int servings
        text[] cuisine_tags
        text[] allergen_tags
        boolean is_system
        boolean is_approved
        uuid created_by FK
        int cook_count
        timestamp created_at
    }

    recipe_ingredients {
        uuid id PK
        uuid recipe_id FK
        uuid ingredient_id FK
        varchar display_name
        numeric quantity
        uuid unit_id FK
        boolean is_optional
    }

    favorite_recipes {
        uuid user_id PK,FK
        uuid recipe_id PK,FK
        timestamp created_at
    }

    meal_plans {
        uuid id PK
        uuid household_id FK
        varchar period_type "daily|weekly"
        date start_date
        date end_date
        uuid created_by FK
    }

    meal_plan_entries {
        uuid id PK
        uuid meal_plan_id FK
        date meal_date
        varchar meal_slot "breakfast|lunch|dinner|snack"
        uuid recipe_id FK
        int servings
        boolean is_cooked
        timestamp cooked_at
    }

    notifications {
        uuid id PK
        uuid household_id FK
        uuid user_id FK
        varchar type "expiring_soon|expired|system"
        varchar title
        text message
        uuid ref_fridge_item_id FK
        boolean is_read
        timestamp created_at
    }

    household_ai_providers {
        uuid id PK
        uuid household_id FK
        varchar role "legacy role for migration"
        varchar display_name
        varchar kind "gemini|openai_compatible"
        text base_url
        varchar model
        text api_key_ciphertext "AES-256-GCM envelope with key version"
        varchar api_key_last4
        boolean enabled
        uuid created_by FK
        timestamp created_at
        timestamp updated_at
    }

    household_ai_provider_selection {
        uuid household_id PK, FK
        uuid provider_id FK "nullable: null means app Gemini"
        timestamp updated_at
    }

    ai_recommendation_cache {
        uuid id PK
        uuid household_id FK
        varchar context_hash UK
        jsonb response_payload
        varchar source "ai|fallback_rule_based"
        varchar provider_kind
        varchar provider_model
        varchar provider_label
        timestamp expires_at
        timestamp created_at
    }

    ai_call_logs {
        uuid id PK
        uuid household_id FK
        uuid user_id FK
        varchar source "ai|cache|fallback_rule_based"
        varchar provider_kind
        varchar provider_model
        varchar provider_label
        int latency_ms
        boolean is_success
        varchar error_code
        timestamp created_at
    }
```

---

## 2. Chứng minh chuẩn hóa 3NF & Quyết định thiết kế

- **1NF (Nguyên tử hóa):** Mọi cột scalar (`quantity`, `expiry_date`, `email`…) chỉ lưu một giá trị đơn. Các trường tag ít thay đổi như `allergies`, `aliases`, `cuisine_tags`, `allergen_tags` dùng PostgreSQL `text[]` để tránh over-join ở quy mô MVP (có giải trình chủ đích).
- **2NF (Không phụ thuộc bộ phận):** Các bảng liên kết có khóa chính phức hợp (`household_members`, `favorite_recipes`, `unit_conversions`) chỉ chứa thuộc tính phụ thuộc toàn bộ khóa chính (`role`/`joined_at`, `created_at`, `factor`).
- **3NF (Không phụ thuộc bắc cầu):**
  - `storage_tip` và `default_shelf_life_days` nằm ở `food_categories`, **không** lặp lại ở `fridge_items` hay `shopping_list_items`.
  - `dimension` (`mass`, `volume`, `count`) nằm ở `units`, không lặp lại ở bảng nghiệp vụ.
  - Quy đổi đơn vị được tách ra bảng `unit_conversions` (`g -> kg`, `factor = 0.001`).
- **Khử chuẩn có chủ đích (Denormalization có giải trình):**
  - `shopping_list_items.item_name` và `fridge_items.item_name` giữ bản snapshot tên tại thời điểm thêm để đảm bảo nếu người dùng nhập thực phẩm chưa có trong từ điển chuẩn (`ingredient_id IS NULL`) hoặc sau này Admin sửa tên chuẩn, lịch sử mua sắm/tồn kho vẫn hiển thị rõ ràng.
  - `inventory_transactions` lưu lịch sử bất biến (append-only) cho 4 loại biến động `purchase`, `consume`, `waste`, `adjust` nhằm phục vụ trang **Báo cáo & Thống kê** nhanh, chính xác.

---

## 3. Ràng buộc & Index quan trọng

- `CHECK (quantity >= 0)` trên `fridge_items`.
- `CHECK (quantity > 0)` trên `shopping_list_items` và `recipe_ingredients`.
- `UNIQUE (household_id, context_hash)` hoặc `UNIQUE (context_hash)` trên `ai_recommendation_cache`.
- **Index tối ưu truy vấn thường xuyên:**
  - `idx_fridge_household_status_expiry (household_id, status, expiry_date)` — truy vấn cảnh báo hết hạn trước 3 ngày và danh sách tủ lạnh.
  - `idx_inventory_tx_household_type_date (household_id, tx_type, occurred_at)` — tổng hợp báo cáo mua sắm/tiêu thụ/lãng phí theo tuần/tháng.
  - `idx_shopping_items_list (list_id, is_purchased)` — hiển thị danh sách mua sắm.
  - `idx_meal_entries_plan_date (meal_plan_id, meal_date)` — hiển thị thực đơn tuần.
