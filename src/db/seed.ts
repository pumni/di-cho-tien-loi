import { eq } from "drizzle-orm";
import { hashPassword } from "../lib/auth";
import { addDaysISO, formatDateISO, normalizeText } from "../lib/utils";
import { db, pool } from "./index";
import {
  foodCategories,
  fridgeItems,
  householdMembers,
  households,
  ingredients,
  inventoryTransactions,
  recipeIngredients,
  recipes,
  shoppingListItems,
  shoppingLists,
  unitConversions,
  units,
  userPreferences,
  users,
} from "./schema";

async function seed() {
  console.log("🌱 Bắt đầu nạp dữ liệu mẫu (seed)...");

  // 1. Units
  const unitData = [
    { code: "g", label: "g", dimension: "mass" },
    { code: "kg", label: "kg", dimension: "mass" },
    { code: "ml", label: "ml", dimension: "volume" },
    { code: "l", label: "lít", dimension: "volume" },
    { code: "qua", label: "quả", dimension: "count" },
    { code: "bo", label: "bó", dimension: "count" },
    { code: "goi", label: "gói", dimension: "count" },
    { code: "hop", label: "hộp", dimension: "count" },
    { code: "muong", label: "muỗng", dimension: "count" },
    { code: "cu", label: "củ", dimension: "count" },
  ];
  for (const u of unitData) {
    await db.insert(units).values(u).onConflictDoNothing({ target: units.code });
  }
  const allUnits = await db.select().from(units);
  const unitMap = new Map(allUnits.map((u) => [u.code, u.id]));

  // 2. Unit conversions
  const conversions = [
    { from: "g", to: "kg", factor: "0.001000" },
    { from: "kg", to: "g", factor: "1000.000000" },
    { from: "ml", to: "l", factor: "0.001000" },
    { from: "l", to: "ml", factor: "1000.000000" },
  ];
  for (const c of conversions) {
    const fromUnitId = unitMap.get(c.from)!;
    const toUnitId = unitMap.get(c.to)!;
    await db
      .insert(unitConversions)
      .values({ fromUnitId, toUnitId, factor: c.factor })
      .onConflictDoNothing();
  }

  // 3. Food categories
  const categoryData = [
    {
      name: "Rau củ quả",
      slug: "rau-cu-qua",
      storageTip:
        "Bọc giấy thấm ẩm trước khi cho vào ngăn rau mát (4–8°C). Không rửa trước khi cất.",
      defaultShelfLifeDays: 5,
    },
    {
      name: "Thịt & Gia cầm",
      slug: "thit-gia-cam",
      storageTip: "Để ngăn mát nếu dùng trong 1–2 ngày; cấp đông ở -18°C nếu bảo quản lâu hơn.",
      defaultShelfLifeDays: 3,
    },
    {
      name: "Thủy hải sản",
      slug: "thuy-hai-san",
      storageTip: "Làm sạch, thấm khô, bọc kín để ngăn đông mềm hoặc ngăn đá tránh lẫn mùi.",
      defaultShelfLifeDays: 2,
    },
    {
      name: "Trứng & Sữa",
      slug: "trung-sua",
      storageTip:
        "Bảo quản ở kệ giữa ngăn mát (không để ở cánh cửa tủ lạnh nơi nhiệt độ thay đổi).",
      defaultShelfLifeDays: 7,
    },
    {
      name: "Đồ khô & Tinh bột",
      slug: "do-kho-tinh-bot",
      storageTip: "Đựng trong hũ kín, để nơi khô ráo thoáng mát, tránh ánh nắng trực tiếp.",
      defaultShelfLifeDays: 90,
    },
    {
      name: "Gia vị",
      slug: "gia-vi",
      storageTip: "Đậy kín nắp sau khi sử dụng; các loại sốt mở nắp nên bảo quản ngăn mát.",
      defaultShelfLifeDays: 120,
    },
  ];
  for (const c of categoryData) {
    await db.insert(foodCategories).values(c).onConflictDoNothing({ target: foodCategories.slug });
  }
  const allCats = await db.select().from(foodCategories);
  const catMap = new Map(allCats.map((c) => [c.slug, c.id]));

  // 4. Ingredients
  const ingData = [
    { name: "Cà chua", cat: "rau-cu-qua", unit: "g", aliases: ["ca chua"] },
    { name: "Hành lá", cat: "rau-cu-qua", unit: "bo", aliases: ["hanh hoa"] },
    { name: "Rau cải ngọt", cat: "rau-cu-qua", unit: "bo", aliases: ["cai ngot"] },
    { name: "Bí đỏ", cat: "rau-cu-qua", unit: "g", aliases: ["bi do"] },
    { name: "Tỏi", cat: "gia-vi", unit: "cu", aliases: ["toi"] },
    { name: "Hành tím", cat: "gia-vi", unit: "cu", aliases: ["hanh kho"] },
    { name: "Trứng gà", cat: "trung-sua", unit: "qua", aliases: ["trung"] },
    { name: "Sữa tươi không đường", cat: "trung-sua", unit: "ml", aliases: ["sua tuoi"] },
    { name: "Thịt heo xay", cat: "thit-gia-cam", unit: "g", aliases: ["thit bam", "thit lon xay"] },
    { name: "Ức gà", cat: "thit-gia-cam", unit: "g", aliases: ["thit ga"] },
    { name: "Tôm tươi", cat: "thuy-hai-san", unit: "g", aliases: ["tom"] },
    { name: "Đậu hũ", cat: "do-kho-tinh-bot", unit: "hop", aliases: ["dau phu"] },
    { name: "Gạo tẻ", cat: "do-kho-tinh-bot", unit: "kg", aliases: ["gao"] },
    { name: "Nước mắm", cat: "gia-vi", unit: "ml", aliases: ["nuoc mam"] },
  ];
  for (const ing of ingData) {
    await db
      .insert(ingredients)
      .values({
        name: ing.name,
        normalizedName: normalizeText(ing.name),
        categoryId: catMap.get(ing.cat)!,
        defaultUnitId: unitMap.get(ing.unit)!,
        aliases: ing.aliases,
        isVerified: true,
      })
      .onConflictDoNothing({ target: ingredients.normalizedName });
  }
  const allIngs = await db.select().from(ingredients);
  const ingMap = new Map(allIngs.map((i) => [i.normalizedName, i.id]));

  // 5. Demo Accounts (Admin + Owner + Member)
  const adminEmail = "admin@dichotienloi.local";
  const ownerEmail = "demo@dichotienloi.local";
  const memberEmail = "member@dichotienloi.local";

  let [adminUser] = await db.select().from(users).where(eq(users.email, adminEmail)).limit(1);
  if (!adminUser) {
    [adminUser] = await db
      .insert(users)
      .values({
        email: adminEmail,
        fullName: "Quản trị viên",
        passwordHash: await hashPassword("Admin@123"),
        role: "admin",
        isActive: true,
      })
      .returning();
  }

  let [ownerUser] = await db.select().from(users).where(eq(users.email, ownerEmail)).limit(1);
  if (!ownerUser) {
    [ownerUser] = await db
      .insert(users)
      .values({
        email: ownerEmail,
        fullName: "Minh Anh (Chủ hộ)",
        passwordHash: await hashPassword("Demo@123"),
        role: "owner",
        isActive: true,
      })
      .returning();

    await db.insert(userPreferences).values({
      userId: ownerUser.id,
      favoriteCuisines: ["Việt Nam"],
      allergies: ["đậu phộng"],
      dietType: "balanced",
      defaultServings: 3,
    });
  }

  let [memberUser] = await db.select().from(users).where(eq(users.email, memberEmail)).limit(1);
  if (!memberUser) {
    [memberUser] = await db
      .insert(users)
      .values({
        email: memberEmail,
        fullName: "Hoàng Nam (Thành viên)",
        passwordHash: await hashPassword("Demo@123"),
        role: "member",
        isActive: true,
      })
      .returning();
  }

  // 6. Demo Household
  let [household] = await db
    .select()
    .from(households)
    .where(eq(households.ownerId, ownerUser.id))
    .limit(1);

  if (!household) {
    [household] = await db
      .insert(households)
      .values({
        name: "Gia đình Minh Anh",
        ownerId: ownerUser.id,
      })
      .returning();

    await db
      .insert(householdMembers)
      .values([
        { householdId: household.id, userId: ownerUser.id, role: "owner" },
        { householdId: household.id, userId: memberUser.id, role: "member" },
      ])
      .onConflictDoNothing();

    const today = formatDateISO(new Date());

    // Sample fridge items (including expiring soon <= 3 days!)
    const seededFridge = await db
      .insert(fridgeItems)
      .values([
        {
          householdId: household.id,
          ingredientId: ingMap.get(normalizeText("Cà chua")) ?? null,
          itemName: "Cà chua",
          categoryId: catMap.get("rau-cu-qua")!,
          quantity: "400",
          unitId: unitMap.get("g")!,
          storageLocation: "cooler",
          purchasedDate: addDaysISO(today, -4),
          expiryDate: addDaysISO(today, 1), // sắp hết hạn!
          status: "active",
        },
        {
          householdId: household.id,
          ingredientId: ingMap.get(normalizeText("Trứng gà")) ?? null,
          itemName: "Trứng gà",
          categoryId: catMap.get("trung-sua")!,
          quantity: "8",
          unitId: unitMap.get("qua")!,
          storageLocation: "cooler",
          purchasedDate: addDaysISO(today, -2),
          expiryDate: addDaysISO(today, 10),
          status: "active",
        },
        {
          householdId: household.id,
          ingredientId: ingMap.get(normalizeText("Sữa tươi không đường")) ?? null,
          itemName: "Sữa tươi không đường",
          categoryId: catMap.get("trung-sua")!,
          quantity: "500",
          unitId: unitMap.get("ml")!,
          storageLocation: "cooler",
          purchasedDate: addDaysISO(today, -5),
          expiryDate: addDaysISO(today, 2), // sắp hết hạn!
          status: "active",
        },
        {
          householdId: household.id,
          ingredientId: ingMap.get(normalizeText("Thịt heo xay")) ?? null,
          itemName: "Thịt heo xay",
          categoryId: catMap.get("thit-gia-cam")!,
          quantity: "500",
          unitId: unitMap.get("g")!,
          storageLocation: "cooler",
          purchasedDate: today,
          expiryDate: addDaysISO(today, 2), // sắp hết hạn!
          status: "active",
        },
        {
          householdId: household.id,
          ingredientId: ingMap.get(normalizeText("Rau cải ngọt")) ?? null,
          itemName: "Rau cải ngọt",
          categoryId: catMap.get("rau-cu-qua")!,
          quantity: "2",
          unitId: unitMap.get("bo")!,
          storageLocation: "cooler",
          purchasedDate: addDaysISO(today, -1),
          expiryDate: addDaysISO(today, 4),
          status: "active",
        },
      ])
      .returning();

    // Sample transaction history for reports
    await db.insert(inventoryTransactions).values([
      ...seededFridge.map((f) => ({
        householdId: household.id,
        fridgeItemId: f.id,
        ingredientId: f.ingredientId,
        categoryId: f.categoryId,
        itemName: f.itemName,
        txType: "purchase",
        quantityDelta: f.quantity,
        unitId: f.unitId,
        actorId: ownerUser.id,
        reason: "Dữ liệu mẫu khởi tạo",
      })),
      {
        householdId: household.id,
        fridgeItemId: null,
        ingredientId: ingMap.get(normalizeText("Hành lá")) ?? null,
        categoryId: catMap.get("rau-cu-qua")!,
        itemName: "Hành lá",
        txType: "waste",
        quantityDelta: "1",
        unitId: unitMap.get("bo")!,
        actorId: ownerUser.id,
        reason: "Héo úa do để quá hạn",
      },
      {
        householdId: household.id,
        fridgeItemId: null,
        ingredientId: ingMap.get(normalizeText("Ức gà")) ?? null,
        categoryId: catMap.get("thit-gia-cam")!,
        itemName: "Ức gà",
        txType: "consume",
        quantityDelta: "300",
        unitId: unitMap.get("g")!,
        actorId: ownerUser.id,
        reason: "Chế biến bữa tối",
      },
    ]);

    // Sample shopping list
    const [list] = await db
      .insert(shoppingLists)
      .values({
        householdId: household.id,
        title: "Đi chợ cuối tuần",
        periodType: "weekly",
        targetDate: today,
        isShared: true,
        createdBy: ownerUser.id,
      })
      .returning();

    await db.insert(shoppingListItems).values([
      {
        listId: list.id,
        ingredientId: ingMap.get(normalizeText("Hành lá")) ?? null,
        itemName: "Hành lá",
        categoryId: catMap.get("rau-cu-qua")!,
        quantity: "1",
        unitId: unitMap.get("bo")!,
        isPurchased: false,
      },
      {
        listId: list.id,
        ingredientId: ingMap.get(normalizeText("Bí đỏ")) ?? null,
        itemName: "Bí đỏ",
        categoryId: catMap.get("rau-cu-qua")!,
        quantity: "500",
        unitId: unitMap.get("g")!,
        isPurchased: true,
        purchasedAt: new Date(),
      },
      {
        listId: list.id,
        ingredientId: ingMap.get(normalizeText("Đậu hũ")) ?? null,
        itemName: "Đậu hũ",
        categoryId: catMap.get("do-kho-tinh-bot")!,
        quantity: "2",
        unitId: unitMap.get("hop")!,
        isPurchased: false,
      },
    ]);
  }

  // 7. System Recipes (dùng cho Rule-based Fallback & kho công thức)
  const existingRecipes = await db.select().from(recipes);
  if (existingRecipes.length === 0) {
    const recipeDefs = [
      {
        title: "Trứng chiên cà chua",
        description: "Món cơm gia đình nhanh gọn, chua ngọt dễ ăn, tận dụng cà chua chín.",
        instructions:
          "Rửa sạch cà chua, bỏ hạt rồi thái múi cau.\nĐánh tan trứng gà với chút nước mắm và hành lá.\nXào mềm cà chua với tỏi phi thơm.\nĐổ trứng vào đảo đều đến khi chín vàng, tắt bếp.",
        prepMinutes: 15,
        servings: 3,
        allergenTags: ["trứng"],
        ings: [
          { name: "Cà chua", qty: "300", unit: "g" },
          { name: "Trứng gà", qty: "4", unit: "qua" },
          { name: "Hành lá", qty: "1", unit: "bo" },
        ],
      },
      {
        title: "Canh cải ngọt thịt băm",
        description: "Món canh thanh mát giải nhiệt, rất hợp cho bữa tối gia đình.",
        instructions:
          "Nhặt và rửa sạch rau cải ngọt, cắt khúc vừa ăn.\nƯớp thịt heo xay với chút nước mắm, tiêu.\nPhi thơm hành tím, xào săn thịt xay rồi thêm 1 lít nước.\nNước sôi cho rau cải vào nấu 3 phút, nêm vừa ăn.",
        prepMinutes: 20,
        servings: 3,
        allergenTags: [],
        ings: [
          { name: "Rau cải ngọt", qty: "1", unit: "bo" },
          { name: "Thịt heo xay", qty: "200", unit: "g" },
          { name: "Hành tím", qty: "1", unit: "cu" },
        ],
      },
      {
        title: "Đậu hũ sốt cà chua thịt băm",
        description: "Món mặn đậm đà, kết hợp thịt xay và cà chua sắp hết hạn.",
        instructions:
          "Cắt đậu hũ thành miếng vuông vừa ăn, chiên sơ cho vàng mặt.\nXào săn thịt heo xay với hành tím băm.\nCho cà chua vào đảo nhuyễn tạo sốt.\nThả đậu hũ vào rim nhỏ lửa 5 phút, rắc hành lá.",
        prepMinutes: 25,
        servings: 3,
        allergenTags: ["đậu nành"],
        ings: [
          { name: "Đậu hũ", qty: "2", unit: "hop" },
          { name: "Cà chua", qty: "300", unit: "g" },
          { name: "Thịt heo xay", qty: "200", unit: "g" },
          { name: "Hành lá", qty: "1", unit: "bo" },
        ],
      },
      {
        title: "Canh bí đỏ thịt băm",
        description: "Canh bí đỏ ngọt bùi, giàu dinh dưỡng cho trẻ nhỏ và người lớn.",
        instructions:
          "Gọt vỏ bí đỏ, rửa sạch và cắt miếng vừa ăn.\nXào thơm thịt heo xay cùng hành tím.\nThêm nước sôi và bí đỏ vào hầm 12 phút đến khi mềm.\nNêm gia vị và thêm hành lá trước khi tắt bếp.",
        prepMinutes: 25,
        servings: 3,
        allergenTags: [],
        ings: [
          { name: "Bí đỏ", qty: "400", unit: "g" },
          { name: "Thịt heo xay", qty: "150", unit: "g" },
          { name: "Hành lá", qty: "1", unit: "bo" },
        ],
      },
      {
        title: "Tôm rim mặn ngọt",
        description: "Món tôm đậm vị ăn kèm cơm trắng nóng.",
        instructions:
          "Bóc vỏ, rút chỉ lưng tôm tươi và rửa sạch.\nPhi thơm tỏi, cho tôm vào đảo nhanh tay lửa lớn.\nThêm nước mắm, đường và rim đến khi sốt sánh bám đều tôm.",
        prepMinutes: 20,
        servings: 2,
        allergenTags: ["hải sản", "tôm"],
        ings: [
          { name: "Tôm tươi", qty: "300", unit: "g" },
          { name: "Tỏi", qty: "1", unit: "cu" },
          { name: "Nước mắm", qty: "20", unit: "ml" },
        ],
      },
      {
        title: "Ức gà áp chảo tỏi",
        description: "Món ăn lành mạnh, ít dầu mỡ, giàu đạm.",
        instructions:
          "Ướp ức gà với muối, tiêu, tỏi băm trong 10 phút.\nLàm nóng chảo với chút dầu ăn.\nÁp chảo mỗi mặt 4–5 phút đến khi vàng đều và chín bên trong.",
        prepMinutes: 25,
        servings: 2,
        allergenTags: [],
        ings: [
          { name: "Ức gà", qty: "300", unit: "g" },
          { name: "Tỏi", qty: "1", unit: "cu" },
        ],
      },
    ];

    for (const def of recipeDefs) {
      const [created] = await db
        .insert(recipes)
        .values({
          title: def.title,
          description: def.description,
          instructions: def.instructions,
          prepMinutes: def.prepMinutes,
          servings: def.servings,
          cuisineTags: ["Việt Nam"],
          allergenTags: def.allergenTags,
          isSystem: true,
          isApproved: true,
          cookCount: Math.floor(Math.random() * 15) + 1,
        })
        .returning();

      await db.insert(recipeIngredients).values(
        def.ings.map((i) => ({
          recipeId: created.id,
          ingredientId: ingMap.get(normalizeText(i.name)) ?? null,
          displayName: i.name,
          quantity: i.qty,
          unitId: unitMap.get(i.unit)!,
          isOptional: false,
        }))
      );
    }
  }

  console.log("✅ Seed hoàn tất!");
  console.log("   - Tài khoản Owner : demo@dichotienloi.local / Demo@123");
  console.log("   - Tài khoản Member: member@dichotienloi.local / Demo@123");
  console.log("   - Tài khoản Admin : admin@dichotienloi.local / Admin@123");
}

seed()
  .catch((err) => {
    console.error("❌ Seed thất bại:", err);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
