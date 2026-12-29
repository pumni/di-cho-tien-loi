import { and, count, eq } from "drizzle-orm";
import { hashPassword } from "../lib/auth";
import { addDaysISO, formatDateISO, normalizeText } from "../lib/utils";
import { db, pool } from "./index";
import {
  aiCallLogs,
  favoriteRecipes,
  foodCategories,
  fridgeItems,
  householdInvites,
  householdMembers,
  households,
  ingredients,
  inventoryTransactions,
  mealPlanEntries,
  mealPlans,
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
  console.log("🌱 Bắt đầu nạp dữ liệu mẫu phong phú (idempotent seed)...");

  // 1. Units
  const unitData = [
    { code: "g", label: "g", dimension: "mass" },
    { code: "kg", label: "kg", dimension: "mass" },
    { code: "ml", label: "ml", dimension: "volume" },
    { code: "l", label: "lít", dimension: "volume" },
    { code: "chai", label: "chai", dimension: "volume" },
    { code: "qua", label: "quả", dimension: "count" },
    { code: "bo", label: "bó", dimension: "count" },
    { code: "goi", label: "gói", dimension: "count" },
    { code: "hop", label: "hộp", dimension: "count" },
    { code: "lo", label: "lọ", dimension: "count" },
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
    {
      name: "Hoa quả & Tráng miệng",
      slug: "hoa-qua-trang-mieng",
      storageTip: "Để chuối, táo riêng với rau lá vì khí ethylene làm rau nhanh héo.",
      defaultShelfLifeDays: 7,
    },
    {
      name: "Đồ uống & Sữa hạt",
      slug: "do-uong-sua-hat",
      storageTip: "Bảo quản lạnh sau khi mở nắp và dùng hết trong vòng 3–5 ngày.",
      defaultShelfLifeDays: 10,
    },
  ];
  for (const c of categoryData) {
    await db.insert(foodCategories).values(c).onConflictDoNothing({ target: foodCategories.slug });
  }
  const allCats = await db.select().from(foodCategories);
  const catMap = new Map(allCats.map((c) => [c.slug, c.id]));

  // 4. Ingredients (36 standard Vietnamese ingredients across all 8 categories)
  const ingData = [
    // Rau củ quả
    { name: "Cà chua", cat: "rau-cu-qua", unit: "g", aliases: ["ca chua", "ca chua bi"] },
    { name: "Hành lá", cat: "rau-cu-qua", unit: "bo", aliases: ["hanh hoa"] },
    { name: "Rau cải ngọt", cat: "rau-cu-qua", unit: "bo", aliases: ["cai ngot"] },
    { name: "Bí đỏ", cat: "rau-cu-qua", unit: "g", aliases: ["bi do"] },
    { name: "Cà rốt", cat: "rau-cu-qua", unit: "g", aliases: ["ca rot"] },
    { name: "Khoai tây", cat: "rau-cu-qua", unit: "g", aliases: ["khoai tay"] },
    { name: "Hành tây", cat: "rau-cu-qua", unit: "cu", aliases: ["hanh tay"] },
    { name: "Dưa leo", cat: "rau-cu-qua", unit: "qua", aliases: ["dua chuot"] },
    { name: "Ớt chuông", cat: "rau-cu-qua", unit: "qua", aliases: ["ot ngot"] },
    { name: "Cải bó xôi", cat: "rau-cu-qua", unit: "bo", aliases: ["rau bina", "spinach"] },
    { name: "Nấm hương", cat: "rau-cu-qua", unit: "g", aliases: ["nam dong co"] },
    { name: "Giá đỗ", cat: "rau-cu-qua", unit: "g", aliases: ["gia"] },
    { name: "Dứa", cat: "rau-cu-qua", unit: "qua", aliases: ["thom", "khom"] },
    // Thịt & Gia cầm
    { name: "Thịt heo xay", cat: "thit-gia-cam", unit: "g", aliases: ["thit bam", "thit lon xay"] },
    { name: "Ức gà", cat: "thit-gia-cam", unit: "g", aliases: ["thit ga"] },
    { name: "Thịt bò thăn", cat: "thit-gia-cam", unit: "g", aliases: ["thit bo"] },
    { name: "Sườn non", cat: "thit-gia-cam", unit: "g", aliases: ["suon heo"] },
    { name: "Thịt ba chỉ", cat: "thit-gia-cam", unit: "g", aliases: ["ba roi"] },
    // Thủy hải sản
    { name: "Tôm tươi", cat: "thuy-hai-san", unit: "g", aliases: ["tom", "tom su"] },
    { name: "Cá hồi", cat: "thuy-hai-san", unit: "g", aliases: ["salmon"] },
    { name: "Cá lóc", cat: "thuy-hai-san", unit: "g", aliases: ["ca qua"] },
    { name: "Mực tươi", cat: "thuy-hai-san", unit: "g", aliases: ["muc", "muc ong"] },
    // Trứng & Sữa
    { name: "Trứng gà", cat: "trung-sua", unit: "qua", aliases: ["trung"] },
    { name: "Sữa tươi không đường", cat: "trung-sua", unit: "ml", aliases: ["sua tuoi"] },
    { name: "Sữa chua không đường", cat: "trung-sua", unit: "hop", aliases: ["sua chua"] },
    { name: "Bơ lạt", cat: "trung-sua", unit: "g", aliases: ["bo sua"] },
    // Đồ khô & Tinh bột
    { name: "Đậu hũ", cat: "do-kho-tinh-bot", unit: "hop", aliases: ["dau phu"] },
    { name: "Gạo tẻ", cat: "do-kho-tinh-bot", unit: "kg", aliases: ["gao", "com nguoi"] },
    { name: "Mì Ý", cat: "do-kho-tinh-bot", unit: "goi", aliases: ["spaghetti", "mi y"] },
    { name: "Bún tươi", cat: "do-kho-tinh-bot", unit: "g", aliases: ["bun"] },
    // Gia vị
    { name: "Tỏi", cat: "gia-vi", unit: "cu", aliases: ["toi"] },
    { name: "Hành tím", cat: "gia-vi", unit: "cu", aliases: ["hanh kho"] },
    { name: "Nước mắm", cat: "gia-vi", unit: "ml", aliases: ["nuoc mam"] },
    { name: "Nước tương", cat: "gia-vi", unit: "ml", aliases: ["xi dau"] },
    { name: "Sả", cat: "gia-vi", unit: "cu", aliases: ["sa cay"] },
    // Hoa quả & Đồ uống
    { name: "Chanh tươi", cat: "hoa-qua-trang-mieng", unit: "qua", aliases: ["chanh"] },
    { name: "Chuối chín", cat: "hoa-qua-trang-mieng", unit: "qua", aliases: ["chuoi"] },
    { name: "Táo", cat: "hoa-qua-trang-mieng", unit: "qua", aliases: ["tao my"] },
    { name: "Sữa đậu nành", cat: "do-uong-sua-hat", unit: "hop", aliases: ["sua dau"] },
    // 2 nguyên liệu mẫu chưa xác minh để demo luồng kiểm duyệt Admin
    {
      name: "Dầu hào",
      cat: "gia-vi",
      unit: "chai",
      aliases: ["dau hao chay", "oyster sauce"],
      isVerified: false,
    },
    {
      name: "Hạt nêm nấm",
      cat: "gia-vi",
      unit: "goi",
      aliases: ["bot nem nam"],
      isVerified: false,
    },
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
        isVerified: "isVerified" in ing ? Boolean(ing.isVerified) : true,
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
  }

  await db
    .insert(userPreferences)
    .values({
      userId: ownerUser.id,
      favoriteCuisines: ["Việt Nam", "Eat Clean"],
      allergies: ["đậu phộng"],
      dietType: "balanced",
      defaultServings: 3,
    })
    .onConflictDoNothing({ target: userPreferences.userId });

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

  await db
    .insert(userPreferences)
    .values({
      userId: memberUser.id,
      favoriteCuisines: ["Việt Nam", "Hàn Quốc"],
      allergies: ["hải sản"],
      dietType: "high-protein",
      defaultServings: 2,
    })
    .onConflictDoNothing({ target: userPreferences.userId });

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
  }

  await db
    .insert(householdMembers)
    .values([
      { householdId: household.id, userId: ownerUser.id, role: "owner" },
      { householdId: household.id, userId: memberUser.id, role: "member" },
    ])
    .onConflictDoNothing();

  // Sample active household invite
  await db
    .insert(householdInvites)
    .values({
      householdId: household.id,
      code: "DEMO2026",
      expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      createdBy: ownerUser.id,
    })
    .onConflictDoNothing({ target: householdInvites.code });

  const today = formatDateISO(new Date());

  // 7. Rich Fridge Inventory (cooler / freezer / pantry, fresh + expiring <= 3d + expired)
  const fridgeDefs = [
    {
      name: "Cà chua",
      cat: "rau-cu-qua",
      qty: "400",
      unit: "g",
      loc: "cooler",
      buyOffset: -4,
      expOffset: 1,
    },
    {
      name: "Trứng gà",
      cat: "trung-sua",
      qty: "8",
      unit: "qua",
      loc: "cooler",
      buyOffset: -2,
      expOffset: 10,
    },
    {
      name: "Sữa tươi không đường",
      cat: "trung-sua",
      qty: "500",
      unit: "ml",
      loc: "cooler",
      buyOffset: -5,
      expOffset: 2,
    },
    {
      name: "Thịt heo xay",
      cat: "thit-gia-cam",
      qty: "500",
      unit: "g",
      loc: "cooler",
      buyOffset: 0,
      expOffset: 2,
    },
    {
      name: "Rau cải ngọt",
      cat: "rau-cu-qua",
      qty: "2",
      unit: "bo",
      loc: "cooler",
      buyOffset: -1,
      expOffset: 4,
    },
    {
      name: "Hành lá",
      cat: "rau-cu-qua",
      qty: "2",
      unit: "bo",
      loc: "cooler",
      buyOffset: -3,
      expOffset: 1,
    },
    {
      name: "Dưa leo",
      cat: "rau-cu-qua",
      qty: "3",
      unit: "qua",
      loc: "cooler",
      buyOffset: -4,
      expOffset: 2,
    },
    {
      name: "Cà rốt",
      cat: "rau-cu-qua",
      qty: "500",
      unit: "g",
      loc: "cooler",
      buyOffset: -1,
      expOffset: 7,
    },
    {
      name: "Khoai tây",
      cat: "rau-cu-qua",
      qty: "1",
      unit: "kg",
      loc: "pantry",
      buyOffset: -2,
      expOffset: 14,
    },
    {
      name: "Thịt bò thăn",
      cat: "thit-gia-cam",
      qty: "350",
      unit: "g",
      loc: "cooler",
      buyOffset: -1,
      expOffset: 2,
    },
    {
      name: "Sữa chua không đường",
      cat: "trung-sua",
      qty: "2",
      unit: "hop",
      loc: "cooler",
      buyOffset: -10,
      expOffset: -1, // quá hạn để demo cảnh báo đỏ!
    },
    {
      name: "Đậu hũ",
      cat: "do-kho-tinh-bot",
      qty: "3",
      unit: "hop",
      loc: "cooler",
      buyOffset: -2,
      expOffset: 3,
    },
    {
      name: "Cá hồi",
      cat: "thuy-hai-san",
      qty: "400",
      unit: "g",
      loc: "freezer",
      buyOffset: -5,
      expOffset: 25,
    },
    {
      name: "Ức gà",
      cat: "thit-gia-cam",
      qty: "600",
      unit: "g",
      loc: "freezer",
      buyOffset: -3,
      expOffset: 30,
    },
    {
      name: "Sườn non",
      cat: "thit-gia-cam",
      qty: "500",
      unit: "g",
      loc: "freezer",
      buyOffset: -4,
      expOffset: 20,
    },
    {
      name: "Gạo tẻ",
      cat: "do-kho-tinh-bot",
      qty: "5",
      unit: "kg",
      loc: "pantry",
      buyOffset: -15,
      expOffset: 120,
    },
    {
      name: "Mì Ý",
      cat: "do-kho-tinh-bot",
      qty: "2",
      unit: "goi",
      loc: "pantry",
      buyOffset: -10,
      expOffset: 90,
    },
    {
      name: "Tỏi",
      cat: "gia-vi",
      qty: "5",
      unit: "cu",
      loc: "pantry",
      buyOffset: -6,
      expOffset: 25,
    },
    {
      name: "Hành tím",
      cat: "gia-vi",
      qty: "6",
      unit: "cu",
      loc: "pantry",
      buyOffset: -6,
      expOffset: 25,
    },
    {
      name: "Nước mắm",
      cat: "gia-vi",
      qty: "500",
      unit: "ml",
      loc: "pantry",
      buyOffset: -20,
      expOffset: 150,
    },
    {
      name: "Chanh tươi",
      cat: "hoa-qua-trang-mieng",
      qty: "6",
      unit: "qua",
      loc: "cooler",
      buyOffset: -2,
      expOffset: 9,
    },
  ];

  const existingFridge = await db
    .select({ itemName: fridgeItems.itemName, storageLocation: fridgeItems.storageLocation })
    .from(fridgeItems)
    .where(and(eq(fridgeItems.householdId, household.id), eq(fridgeItems.status, "active")));
  const fridgeKeys = new Set(existingFridge.map((f) => `${f.itemName}::${f.storageLocation}`));

  for (const fd of fridgeDefs) {
    const key = `${fd.name}::${fd.loc}`;
    if (fridgeKeys.has(key)) continue;
    await db.insert(fridgeItems).values({
      householdId: household.id,
      ingredientId: ingMap.get(normalizeText(fd.name)) ?? null,
      itemName: fd.name,
      categoryId: catMap.get(fd.cat)!,
      quantity: fd.qty,
      unitId: unitMap.get(fd.unit)!,
      storageLocation: fd.loc,
      purchasedDate: addDaysISO(today, fd.buyOffset),
      expiryDate: addDaysISO(today, fd.expOffset),
      status: "active",
    });
  }

  // 8. Rich 30-day Historical Inventory Transactions for Reports & Charts
  const [seedHistoryCount] = await db
    .select({ value: count() })
    .from(inventoryTransactions)
    .where(
      and(
        eq(inventoryTransactions.householdId, household.id),
        eq(inventoryTransactions.reason, "[seed-history]")
      )
    );

  if ((seedHistoryCount?.value ?? 0) === 0) {
    const historyDefs: Array<{
      daysAgo: number;
      txType: "purchase" | "consume" | "waste" | "adjust";
      itemName: string;
      cat: string;
      qty: string;
      unit: string;
    }> = [
      {
        daysAgo: 26,
        txType: "purchase",
        itemName: "Gạo tẻ",
        cat: "do-kho-tinh-bot",
        qty: "5",
        unit: "kg",
      },
      {
        daysAgo: 25,
        txType: "purchase",
        itemName: "Thịt ba chỉ",
        cat: "thit-gia-cam",
        qty: "700",
        unit: "g",
      },
      {
        daysAgo: 24,
        txType: "purchase",
        itemName: "Cá hồi",
        cat: "thuy-hai-san",
        qty: "400",
        unit: "g",
      },
      {
        daysAgo: 23,
        txType: "consume",
        itemName: "Thịt ba chỉ",
        cat: "thit-gia-cam",
        qty: "400",
        unit: "g",
      },
      {
        daysAgo: 22,
        txType: "purchase",
        itemName: "Rau cải ngọt",
        cat: "rau-cu-qua",
        qty: "3",
        unit: "bo",
      },
      {
        daysAgo: 21,
        txType: "consume",
        itemName: "Cá hồi",
        cat: "thuy-hai-san",
        qty: "400",
        unit: "g",
      },
      {
        daysAgo: 20,
        txType: "purchase",
        itemName: "Sữa tươi không đường",
        cat: "trung-sua",
        qty: "1",
        unit: "l",
      },
      {
        daysAgo: 19,
        txType: "consume",
        itemName: "Rau cải ngọt",
        cat: "rau-cu-qua",
        qty: "2",
        unit: "bo",
      },
      {
        daysAgo: 18,
        txType: "waste",
        itemName: "Rau cải ngọt",
        cat: "rau-cu-qua",
        qty: "1",
        unit: "bo",
      },
      {
        daysAgo: 17,
        txType: "purchase",
        itemName: "Ức gà",
        cat: "thit-gia-cam",
        qty: "1",
        unit: "kg",
      },
      {
        daysAgo: 16,
        txType: "consume",
        itemName: "Sữa tươi không đường",
        cat: "trung-sua",
        qty: "600",
        unit: "ml",
      },
      {
        daysAgo: 15,
        txType: "purchase",
        itemName: "Chuối chín",
        cat: "hoa-qua-trang-mieng",
        qty: "6",
        unit: "qua",
      },
      {
        daysAgo: 14,
        txType: "consume",
        itemName: "Ức gà",
        cat: "thit-gia-cam",
        qty: "500",
        unit: "g",
      },
      {
        daysAgo: 13,
        txType: "waste",
        itemName: "Chuối chín",
        cat: "hoa-qua-trang-mieng",
        qty: "2",
        unit: "qua",
      },
      {
        daysAgo: 12,
        txType: "purchase",
        itemName: "Cà chua",
        cat: "rau-cu-qua",
        qty: "800",
        unit: "g",
      },
      {
        daysAgo: 11,
        txType: "purchase",
        itemName: "Tôm tươi",
        cat: "thuy-hai-san",
        qty: "500",
        unit: "g",
      },
      {
        daysAgo: 10,
        txType: "consume",
        itemName: "Tôm tươi",
        cat: "thuy-hai-san",
        qty: "500",
        unit: "g",
      },
      {
        daysAgo: 9,
        txType: "consume",
        itemName: "Cà chua",
        cat: "rau-cu-qua",
        qty: "500",
        unit: "g",
      },
      {
        daysAgo: 8,
        txType: "purchase",
        itemName: "Sữa chua không đường",
        cat: "trung-sua",
        qty: "4",
        unit: "hop",
      },
      {
        daysAgo: 7,
        txType: "purchase",
        itemName: "Thịt bò thăn",
        cat: "thit-gia-cam",
        qty: "600",
        unit: "g",
      },
      {
        daysAgo: 6,
        txType: "consume",
        itemName: "Thịt bò thăn",
        cat: "thit-gia-cam",
        qty: "350",
        unit: "g",
      },
      {
        daysAgo: 5,
        txType: "purchase",
        itemName: "Sườn non",
        cat: "thit-gia-cam",
        qty: "500",
        unit: "g",
      },
      {
        daysAgo: 4,
        txType: "consume",
        itemName: "Sữa chua không đường",
        cat: "trung-sua",
        qty: "2",
        unit: "hop",
      },
      {
        daysAgo: 3,
        txType: "adjust",
        itemName: "Gạo tẻ",
        cat: "do-kho-tinh-bot",
        qty: "-0.5",
        unit: "kg",
      },
      {
        daysAgo: 3,
        txType: "waste",
        itemName: "Cà chua",
        cat: "rau-cu-qua",
        qty: "150",
        unit: "g",
      },
      {
        daysAgo: 2,
        txType: "purchase",
        itemName: "Táo",
        cat: "hoa-qua-trang-mieng",
        qty: "4",
        unit: "qua",
      },
      {
        daysAgo: 1,
        txType: "consume",
        itemName: "Táo",
        cat: "hoa-qua-trang-mieng",
        qty: "2",
        unit: "qua",
      },
    ];

    await db.insert(inventoryTransactions).values(
      historyDefs.map((h) => ({
        householdId: household.id,
        fridgeItemId: null,
        ingredientId: ingMap.get(normalizeText(h.itemName)) ?? null,
        categoryId: catMap.get(h.cat)!,
        itemName: h.itemName,
        txType: h.txType,
        quantityDelta: h.qty,
        unitId: unitMap.get(h.unit)!,
        actorId: ownerUser.id,
        reason: "[seed-history]",
        occurredAt: new Date(Date.now() - h.daysAgo * 24 * 60 * 60 * 1000),
      }))
    );
  }

  // 9. Rich Shopping Lists (shared weekly/daily + assigned members + private list)
  const existingLists = await db
    .select({ id: shoppingLists.id, title: shoppingLists.title })
    .from(shoppingLists)
    .where(eq(shoppingLists.householdId, household.id));
  const listByTitle = new Map(existingLists.map((l) => [l.title, l.id]));

  const shoppingDefs = [
    {
      title: "Đi chợ cuối tuần",
      periodType: "weekly" as const,
      isShared: true,
      targetOffset: 0,
      items: [
        {
          name: "Hành lá",
          cat: "rau-cu-qua",
          qty: "1",
          unit: "bo",
          purchased: false,
          assigned: ownerUser.id,
          note: "Chọn hành tươi xanh",
        },
        {
          name: "Bí đỏ",
          cat: "rau-cu-qua",
          qty: "500",
          unit: "g",
          purchased: true,
          assigned: memberUser.id,
          note: null,
        },
        {
          name: "Đậu hũ",
          cat: "do-kho-tinh-bot",
          qty: "2",
          unit: "hop",
          purchased: false,
          assigned: memberUser.id,
          note: "Đậu non chiên vàng",
        },
      ],
    },
    {
      title: "Thực phẩm bổ sung đầu tuần",
      periodType: "weekly" as const,
      isShared: true,
      targetOffset: 1,
      items: [
        {
          name: "Cá lóc",
          cat: "thuy-hai-san",
          qty: "600",
          unit: "g",
          purchased: false,
          assigned: ownerUser.id,
          note: "Nhờ làm sạch sẵn",
        },
        {
          name: "Dứa",
          cat: "rau-cu-qua",
          qty: "1",
          unit: "qua",
          purchased: false,
          assigned: memberUser.id,
          note: "Nấu canh chua",
        },
        {
          name: "Giá đỗ",
          cat: "rau-cu-qua",
          qty: "300",
          unit: "g",
          purchased: true,
          assigned: memberUser.id,
          note: null,
        },
        {
          name: "Ớt chuông",
          cat: "rau-cu-qua",
          qty: "2",
          unit: "qua",
          purchased: false,
          assigned: null,
          note: "1 đỏ, 1 vàng",
        },
        {
          name: "Sữa đậu nành",
          cat: "do-uong-sua-hat",
          qty: "2",
          unit: "hop",
          purchased: true,
          assigned: ownerUser.id,
          note: "Loại ít đường",
        },
      ],
    },
    {
      title: "Đi chợ nhanh sáng mai",
      periodType: "daily" as const,
      isShared: true,
      targetOffset: 1,
      items: [
        {
          name: "Bún tươi",
          cat: "do-kho-tinh-bot",
          qty: "500",
          unit: "g",
          purchased: false,
          assigned: memberUser.id,
          note: null,
        },
        {
          name: "Chuối chín",
          cat: "hoa-qua-trang-mieng",
          qty: "6",
          unit: "qua",
          purchased: false,
          assigned: null,
          note: null,
        },
        {
          name: "Sả",
          cat: "gia-vi",
          qty: "3",
          unit: "cu",
          purchased: false,
          assigned: ownerUser.id,
          note: null,
        },
      ],
    },
    {
      title: "Danh sách riêng của Minh Anh",
      periodType: "daily" as const,
      isShared: false,
      targetOffset: 0,
      items: [
        {
          name: "Táo",
          cat: "hoa-qua-trang-mieng",
          qty: "4",
          unit: "qua",
          purchased: false,
          assigned: ownerUser.id,
          note: "Táo giòn mang đi làm",
        },
        {
          name: "Bơ lạt",
          cat: "trung-sua",
          qty: "200",
          unit: "g",
          purchased: true,
          assigned: ownerUser.id,
          note: null,
        },
      ],
    },
  ];

  for (const sDef of shoppingDefs) {
    if (listByTitle.has(sDef.title)) continue;
    const [createdList] = await db
      .insert(shoppingLists)
      .values({
        householdId: household.id,
        title: sDef.title,
        periodType: sDef.periodType,
        targetDate: addDaysISO(today, sDef.targetOffset),
        isShared: sDef.isShared,
        createdBy: ownerUser.id,
      })
      .returning();

    await db.insert(shoppingListItems).values(
      sDef.items.map((item) => ({
        listId: createdList.id,
        ingredientId: ingMap.get(normalizeText(item.name)) ?? null,
        itemName: item.name,
        categoryId: catMap.get(item.cat)!,
        quantity: item.qty,
        unitId: unitMap.get(item.unit)!,
        isPurchased: item.purchased,
        purchasedAt: item.purchased ? new Date() : null,
        assignedTo: item.assigned,
        note: item.note,
      }))
    );
  }

  // 10. Rich Recipes (18 total: 16 approved + 2 pending user submissions)
  const existingRecipes = await db.select().from(recipes);
  const recipeTitleMap = new Map(existingRecipes.map((r) => [r.title, r.id]));

  const recipeDefs = [
    {
      title: "Trứng chiên cà chua",
      description: "Món cơm gia đình nhanh gọn, chua ngọt dễ ăn, tận dụng cà chua chín.",
      instructions:
        "Rửa sạch cà chua, bỏ hạt rồi thái múi cau.\nĐánh tan trứng gà với chút nước mắm và hành lá.\nXào mềm cà chua với tỏi phi thơm.\nĐổ trứng vào đảo đều đến khi chín vàng, tắt bếp.",
      prepMinutes: 15,
      servings: 3,
      cookCount: 18,
      cuisineTags: ["Việt Nam"],
      allergenTags: ["trứng"],
      isSystem: true,
      isApproved: true,
      createdBy: null as string | null,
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
      cookCount: 15,
      cuisineTags: ["Việt Nam"],
      allergenTags: [],
      isSystem: true,
      isApproved: true,
      createdBy: null,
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
      cookCount: 22,
      cuisineTags: ["Việt Nam"],
      allergenTags: ["đậu nành"],
      isSystem: true,
      isApproved: true,
      createdBy: null,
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
      cookCount: 9,
      cuisineTags: ["Việt Nam"],
      allergenTags: [],
      isSystem: true,
      isApproved: true,
      createdBy: null,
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
      cookCount: 11,
      cuisineTags: ["Việt Nam"],
      allergenTags: ["hải sản", "tôm"],
      isSystem: true,
      isApproved: true,
      createdBy: null,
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
      cookCount: 12,
      cuisineTags: ["Eat Clean"],
      allergenTags: [],
      isSystem: true,
      isApproved: true,
      createdBy: null,
      ings: [
        { name: "Ức gà", qty: "300", unit: "g" },
        { name: "Tỏi", qty: "1", unit: "cu" },
      ],
    },
    {
      title: "Canh chua cá lóc",
      description: "Canh chua miền Nam thanh mát với dứa, cà chua và giá đỗ.",
      instructions:
        "Làm sạch cá lóc, cắt khúc vừa ăn.\nXào sơ cà chua và dứa cho thơm rồi đổ 1 lít nước đun sôi.\nCho cá lóc vào nấu chín, thêm nước cốt chanh và nước mắm.\nThả giá đỗ, hành lá rồi tắt bếp.",
      prepMinutes: 35,
      servings: 3,
      cookCount: 14,
      cuisineTags: ["Việt Nam"],
      allergenTags: ["hải sản"],
      isSystem: true,
      isApproved: true,
      createdBy: null,
      ings: [
        { name: "Cá lóc", qty: "500", unit: "g" },
        { name: "Cà chua", qty: "200", unit: "g" },
        { name: "Dứa", qty: "1", unit: "qua" },
        { name: "Giá đỗ", qty: "200", unit: "g" },
        { name: "Chanh tươi", qty: "1", unit: "qua" },
      ],
    },
    {
      title: "Thịt bò xào hành tây",
      description: "Thịt bò mềm ngọt xào lửa lớn cùng hành tây thơm giòn.",
      instructions:
        "Thái mỏng thịt bò thăn, ướp với tỏi băm và nước tương 10 phút.\nCắt múi cau hành tây.\nXào nhanh thịt bò lửa lớn 2 phút rồi trút ra đĩa.\nXào hành tây chín tới, đổ thịt bò vào đảo đều thêm hành lá.",
      prepMinutes: 20,
      servings: 3,
      cookCount: 16,
      cuisineTags: ["Việt Nam"],
      allergenTags: ["đậu nành"],
      isSystem: true,
      isApproved: true,
      createdBy: null,
      ings: [
        { name: "Thịt bò thăn", qty: "300", unit: "g" },
        { name: "Hành tây", qty: "1", unit: "cu" },
        { name: "Tỏi", qty: "1", unit: "cu" },
        { name: "Nước tương", qty: "15", unit: "ml" },
        { name: "Hành lá", qty: "1", unit: "bo" },
      ],
    },
    {
      title: "Canh khoai tây cà rốt sườn non",
      description: "Món canh hầm ngọt xương, bổ dưỡng cho bữa tối se lạnh.",
      instructions:
        "Chần sơ sườn non qua nước sôi cho sạch.\nNinh sườn với 1.2 lít nước trong 25 phút.\nGọt vỏ khoai tây, cà rốt, cắt khối vừa ăn rồi cho vào hầm thêm 15 phút.\nNêm vừa miệng và rắc hành lá.",
      prepMinutes: 45,
      servings: 4,
      cookCount: 8,
      cuisineTags: ["Việt Nam"],
      allergenTags: [],
      isSystem: true,
      isApproved: true,
      createdBy: null,
      ings: [
        { name: "Sườn non", qty: "400", unit: "g" },
        { name: "Khoai tây", qty: "400", unit: "g" },
        { name: "Cà rốt", qty: "200", unit: "g" },
        { name: "Hành lá", qty: "1", unit: "bo" },
      ],
    },
    {
      title: "Salad ức gà dưa leo",
      description: "Bữa tối nhẹ nhàng ít calo, giòn mát với dưa leo và chanh tươi.",
      instructions:
        "Luộc hoặc áp chảo chín ức gà rồi xé sợi.\nThái lát dưa leo và cà chua bi.\nTrộn đều với nước cốt chanh, chút muối tiêu và sữa chua không đường làm sốt.",
      prepMinutes: 15,
      servings: 2,
      cookCount: 10,
      cuisineTags: ["Eat Clean"],
      allergenTags: ["sữa"],
      isSystem: true,
      isApproved: true,
      createdBy: null,
      ings: [
        { name: "Ức gà", qty: "250", unit: "g" },
        { name: "Dưa leo", qty: "2", unit: "qua" },
        { name: "Cà chua", qty: "150", unit: "g" },
        { name: "Chanh tươi", qty: "1", unit: "qua" },
        { name: "Sữa chua không đường", qty: "1", unit: "hop" },
      ],
    },
    {
      title: "Cá hồi áp chảo bơ tỏi",
      description: "Miếng cá hồi da giòn béo ngậy hòa quyện mùi bơ tỏi thơm lừng.",
      instructions:
        "Thấm khô cá hồi, ướp muối tiêu hai mặt.\nÁp chảo phần da trước 3 phút cho vàng giòn.\nLật mặt cá, thêm bơ lạt và tỏi đập dập rưới đều lên cá 2 phút.\nVắt thêm chút chanh trước khi thưởng thức.",
      prepMinutes: 20,
      servings: 2,
      cookCount: 13,
      cuisineTags: ["Nhật Bản", "Eat Clean"],
      allergenTags: ["hải sản", "sữa"],
      isSystem: true,
      isApproved: true,
      createdBy: null,
      ings: [
        { name: "Cá hồi", qty: "300", unit: "g" },
        { name: "Bơ lạt", qty: "30", unit: "g" },
        { name: "Tỏi", qty: "1", unit: "cu" },
        { name: "Chanh tươi", qty: "1", unit: "qua" },
      ],
    },
    {
      title: "Mực xào ớt chuông",
      description: "Mực giòn ngọt kết hợp màu sắc bắt mắt của ớt chuông và hành tây.",
      instructions:
        "Làm sạch mực tươi, khía vảy rồng và cắt miếng vừa ăn.\nCắt ớt chuông và hành tây thành miếng vuông.\nPhi thơm tỏi, xào nhanh mực lửa lớn 2 phút.\nCho rau củ vào đảo đều, nêm nước mắm vừa ăn.",
      prepMinutes: 20,
      servings: 3,
      cookCount: 7,
      cuisineTags: ["Việt Nam"],
      allergenTags: ["hải sản"],
      isSystem: true,
      isApproved: true,
      createdBy: null,
      ings: [
        { name: "Mực tươi", qty: "350", unit: "g" },
        { name: "Ớt chuông", qty: "2", unit: "qua" },
        { name: "Hành tây", qty: "1", unit: "cu" },
        { name: "Tỏi", qty: "1", unit: "cu" },
      ],
    },
    {
      title: "Đậu hũ chiên sả ớt",
      description: "Món chay thanh đạm, vỏ ngoài giòn rụm dậy mùi sả thơm.",
      instructions:
        "Cắt đậu hũ thành miếng vuông, chiên vàng giòn các mặt.\nBăm nhuyễn sả và hành tím.\nPhi thơm sả với chút dầu, nêm nước tương rồi cho đậu hũ vào xóc đều.",
      prepMinutes: 20,
      servings: 2,
      cookCount: 6,
      cuisineTags: ["Chay", "Việt Nam"],
      allergenTags: ["đậu nành"],
      isSystem: true,
      isApproved: true,
      createdBy: null,
      ings: [
        { name: "Đậu hũ", qty: "2", unit: "hop" },
        { name: "Sả", qty: "2", unit: "cu" },
        { name: "Nước tương", qty: "20", unit: "ml" },
      ],
    },
    {
      title: "Mì Ý sốt cà chua thịt băm",
      description: "Món Âu quen thuộc dễ nấu, rất được các bé yêu thích.",
      instructions:
        "Luộc mì Ý trong nước sôi có chút muối khoảng 8–10 phút.\nPhi thơm tỏi và hành tây băm, xào săn thịt heo xay.\nThêm cà chua băm nhuyễn đun sệt thành sốt Bolognese.\nTrộn đều mì Ý với sốt nóng và thưởng thức.",
      prepMinutes: 30,
      servings: 3,
      cookCount: 19,
      cuisineTags: ["Âu"],
      allergenTags: ["gluten"],
      isSystem: true,
      isApproved: true,
      createdBy: null,
      ings: [
        { name: "Mì Ý", qty: "1", unit: "goi" },
        { name: "Thịt heo xay", qty: "250", unit: "g" },
        { name: "Cà chua", qty: "350", unit: "g" },
        { name: "Hành tây", qty: "1", unit: "cu" },
      ],
    },
    {
      title: "Cơm chiên trứng rau củ",
      description: "Tận dụng cơm nguội, cà rốt và trứng gà thành bữa sáng đủ chất.",
      instructions:
        "Hạt lựu cà rốt rồi chần sơ 2 phút.\nĐánh tan trứng gà, chiên tơi cùng cơm nguội trên lửa vừa.\nThêm cà rốt, hành lá, nêm chút nước tương rồi đảo ráo.",
      prepMinutes: 15,
      servings: 2,
      cookCount: 10,
      cuisineTags: ["Châu Á", "Việt Nam"],
      allergenTags: ["trứng", "đậu nành"],
      isSystem: true,
      isApproved: true,
      createdBy: null,
      ings: [
        { name: "Trứng gà", qty: "2", unit: "qua" },
        { name: "Cà rốt", qty: "100", unit: "g" },
        { name: "Hành lá", qty: "1", unit: "bo" },
        { name: "Nước tương", qty: "15", unit: "ml" },
      ],
    },
    {
      title: "Sườn non rim chua ngọt",
      description: "Sườn mềm thấm sốt chua ngọt đậm đà ăn kèm cơm nóng.",
      instructions:
        "Chặt sườn non miếng vừa ăn, luộc sơ 3 phút.\nChiên sơ sườn cho se vàng các mặt.\nPha nước mắm, đường, nước cốt chanh và tỏi băm rồi rim sườn đến khi cạn sốt sánh.",
      prepMinutes: 35,
      servings: 3,
      cookCount: 5,
      cuisineTags: ["Việt Nam"],
      allergenTags: [],
      isSystem: true,
      isApproved: true,
      createdBy: null,
      ings: [
        { name: "Sườn non", qty: "500", unit: "g" },
        { name: "Tỏi", qty: "1", unit: "cu" },
        { name: "Chanh tươi", qty: "1", unit: "qua" },
        { name: "Nước mắm", qty: "30", unit: "ml" },
      ],
    },
    // 2 Pending user-contributed recipes (for testing creator view + Admin moderation)
    {
      title: "Bún thịt xào sả ớt",
      description: "Món bún trộn nhanh gọn cho bữa trưa, đóng góp bởi Minh Anh.",
      instructions:
        "Xào thơm sả băm với thịt heo xay.\nTrụng sơ giá đỗ.\nXếp bún tươi ra tô, thêm thịt xào, dưa leo thái sợi và rưới nước mắm chua ngọt.",
      prepMinutes: 20,
      servings: 2,
      cookCount: 0,
      cuisineTags: ["Việt Nam"],
      allergenTags: [],
      isSystem: false,
      isApproved: false,
      createdBy: ownerUser.id,
      ings: [
        { name: "Bún tươi", qty: "400", unit: "g" },
        { name: "Thịt heo xay", qty: "250", unit: "g" },
        { name: "Sả", qty: "2", unit: "cu" },
        { name: "Dưa leo", qty: "1", unit: "qua" },
      ],
    },
    {
      title: "Sữa chua hoa quả giải nhiệt",
      description: "Món tráng miệng lành mạnh từ sữa chua và trái cây tươi.",
      instructions:
        "Cắt hạt lựu táo và chuối chín.\nTrộn đều với sữa chua không đường để lạnh 15 phút trước khi dùng.",
      prepMinutes: 10,
      servings: 2,
      cookCount: 0,
      cuisineTags: ["Eat Clean"],
      allergenTags: ["sữa"],
      isSystem: false,
      isApproved: false,
      createdBy: ownerUser.id,
      ings: [
        { name: "Sữa chua không đường", qty: "2", unit: "hop" },
        { name: "Táo", qty: "1", unit: "qua" },
        { name: "Chuối chín", qty: "2", unit: "qua" },
      ],
    },
  ];

  for (const def of recipeDefs) {
    if (recipeTitleMap.has(def.title)) continue;
    const [created] = await db
      .insert(recipes)
      .values({
        title: def.title,
        description: def.description,
        instructions: def.instructions,
        prepMinutes: def.prepMinutes,
        servings: def.servings,
        cuisineTags: def.cuisineTags,
        allergenTags: def.allergenTags,
        isSystem: def.isSystem,
        isApproved: def.isApproved,
        createdBy: def.createdBy,
        cookCount: def.cookCount,
      })
      .returning();

    recipeTitleMap.set(created.title, created.id);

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

  // 11. Favorite Recipes
  const favSeeds = [
    { userId: ownerUser.id, title: "Đậu hũ sốt cà chua thịt băm" },
    { userId: ownerUser.id, title: "Mì Ý sốt cà chua thịt băm" },
    { userId: ownerUser.id, title: "Salad ức gà dưa leo" },
    { userId: ownerUser.id, title: "Cá hồi áp chảo bơ tỏi" },
    { userId: memberUser.id, title: "Trứng chiên cà chua" },
    { userId: memberUser.id, title: "Thịt bò xào hành tây" },
  ];
  for (const f of favSeeds) {
    const rId = recipeTitleMap.get(f.title);
    if (!rId) continue;
    await db
      .insert(favoriteRecipes)
      .values({ userId: f.userId, recipeId: rId })
      .onConflictDoNothing();
  }

  // 12. Current Week Meal Plan entries
  const startDate = today;
  const endDate = addDaysISO(today, 6);
  let [plan] = await db
    .select()
    .from(mealPlans)
    .where(eq(mealPlans.householdId, household.id))
    .limit(1);

  if (!plan) {
    [plan] = await db
      .insert(mealPlans)
      .values({
        householdId: household.id,
        periodType: "weekly",
        startDate,
        endDate,
        createdBy: ownerUser.id,
      })
      .returning();
  }

  const existingEntries = await db
    .select({ mealDate: mealPlanEntries.mealDate, mealSlot: mealPlanEntries.mealSlot })
    .from(mealPlanEntries)
    .where(eq(mealPlanEntries.mealPlanId, plan.id));
  const entryKeys = new Set(existingEntries.map((e) => `${e.mealDate}::${e.mealSlot}`));

  const mealDefs = [
    { offset: 0, slot: "breakfast", title: "Cơm chiên trứng rau củ", servings: 3, cooked: true },
    { offset: 0, slot: "lunch", title: "Trứng chiên cà chua", servings: 3, cooked: false },
    { offset: 0, slot: "dinner", title: "Đậu hũ sốt cà chua thịt băm", servings: 3, cooked: false },
    { offset: 1, slot: "lunch", title: "Canh cải ngọt thịt băm", servings: 3, cooked: false },
    { offset: 1, slot: "dinner", title: "Thịt bò xào hành tây", servings: 3, cooked: false },
    { offset: 2, slot: "lunch", title: "Salad ức gà dưa leo", servings: 2, cooked: false },
    { offset: 2, slot: "dinner", title: "Mì Ý sốt cà chua thịt băm", servings: 3, cooked: false },
    { offset: 3, slot: "dinner", title: "Canh chua cá lóc", servings: 3, cooked: false },
    { offset: 4, slot: "dinner", title: "Cá hồi áp chảo bơ tỏi", servings: 2, cooked: false },
    {
      offset: 5,
      slot: "dinner",
      title: "Canh khoai tây cà rốt sườn non",
      servings: 4,
      cooked: false,
    },
  ];

  for (const m of mealDefs) {
    const mealDate = addDaysISO(plan.startDate, m.offset);
    const key = `${mealDate}::${m.slot}`;
    const rId = recipeTitleMap.get(m.title);
    if (entryKeys.has(key) || !rId) continue;
    await db.insert(mealPlanEntries).values({
      mealPlanId: plan.id,
      mealDate,
      mealSlot: m.slot,
      recipeId: rId,
      servings: m.servings,
      isCooked: m.cooked,
      cookedAt: m.cooked ? new Date() : null,
    });
  }

  // 13. Seed a few AI call logs ONLY on fresh DB (preserve real logs if already present)
  const [aiLogCount] = await db.select({ value: count() }).from(aiCallLogs);
  if ((aiLogCount?.value ?? 0) === 0) {
    await db.insert(aiCallLogs).values([
      {
        householdId: household.id,
        userId: ownerUser.id,
        source: "gemini",
        latencyMs: 3820,
        isSuccess: true,
        errorCode: null,
      },
      {
        householdId: household.id,
        userId: ownerUser.id,
        source: "cache",
        latencyMs: 18,
        isSuccess: true,
        errorCode: null,
      },
      {
        householdId: household.id,
        userId: memberUser.id,
        source: "fallback_rule_based",
        latencyMs: 10025,
        isSuccess: false,
        errorCode: "GEMINI_TIMEOUT",
      },
    ]);
  }

  console.log("✅ Seed phong phú hoàn tất!");
  console.log("   - Tài khoản Owner : demo@dichotienloi.local / Demo@123");
  console.log("   - Tài khoản Member: member@dichotienloi.local / Demo@123");
  console.log("   - Tài khoản Admin : admin@dichotienloi.local / Admin@123");
  console.log("   - Mã mời demo     : DEMO2026");
}

seed()
  .catch((err) => {
    console.error("❌ Seed thất bại:", err);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
