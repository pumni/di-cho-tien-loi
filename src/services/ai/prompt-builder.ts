import {
  buildAllergySubstitutionHint,
  describeAllergiesForPrompt,
  findFridgeItemAllergy,
  normalizeAllergies,
} from "./allergies";
import type { FridgeContextItem, RecommendationContext, RecommendationPromptParts } from "./types";

const DIET_LABELS: Record<string, string> = {
  balanced: "Cân bằng dinh dưỡng gia đình",
  "eat-clean": "Eat Clean (lành mạnh, ít dầu mỡ, ưu tiên rau xanh và đạm nạc)",
  vegetarian: "Ăn chay (tuyệt đối không dùng thịt, cá, hải sản, nước mắm)",
  "low-carb": "Ít tinh bột (Low-carb, hạn chế cơm, bún, mì, bánh mì, đường, khoai tây)",
  "high-protein": "Giàu đạm (ưu tiên thịt nạc, trứng, đậu hũ, cá nếu không dị ứng)",
};

const STORAGE_LABELS: Record<string, string> = {
  cooler: "ngăn mát",
  freezer: "ngăn đông",
  pantry: "tủ khô",
};

const DEFAULT_UNIT_CODES = [
  "g",
  "kg",
  "ml",
  "l",
  "chai",
  "qua",
  "bo",
  "goi",
  "hop",
  "lo",
  "muong",
  "cu",
];

export interface PromptOptions {
  /** Một số API OpenAI-compatible bắt buộc JSON root là object thay vì mảng. */
  wrapInObject?: boolean;
  /** Phản hồi sửa lỗi ngắn khi retry sau khi lượt trước bị lọc dị ứng. */
  feedback?: string;
}

function formatFridgeLine(item: FridgeContextItem): string {
  const location = item.storageLocation ? `, ${STORAGE_LABELS[item.storageLocation] ?? ""}` : "";
  const dayLabel =
    item.daysLeft === 0
      ? "hết hạn hôm nay"
      : item.isExpiringSoon
        ? `SẮP HẾT HẠN: còn ${item.daysLeft} ngày`
        : `còn ${item.daysLeft} ngày`;
  return `- ${item.itemName}: ${item.quantity} ${item.unitCode} [${dayLabel}${location}]`;
}

const DEFAULT_MAX_SUGGESTIONS = 4;
const MIN_SUGGESTIONS = 1;
const MAX_SUGGESTIONS = 6;

export function clampMaxSuggestions(value?: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_MAX_SUGGESTIONS;
  return Math.min(MAX_SUGGESTIONS, Math.max(MIN_SUGGESTIONS, Math.round(value)));
}

export function buildRecommendationPromptParts(
  context: RecommendationContext,
  options: PromptOptions = {}
): RecommendationPromptParts {
  const allergies = normalizeAllergies(context.allergies);
  const allergyDescriptions = describeAllergiesForPrompt(allergies);
  const substitutionHint = buildAllergySubstitutionHint(allergies);
  const targetCount = clampMaxSuggestions(context.maxSuggestions);
  // Khi có dị ứng, xin thêm 1 món dự phòng (tối đa 6 theo schema) để sau khi lọc vẫn đủ số món người dùng chọn.
  const requestCount = Math.min(MAX_SUGGESTIONS, targetCount + (allergies.length > 0 ? 1 : 0));

  // Loại bỏ nguyên liệu dính dị ứng khỏi danh sách được phép gợi ý để tránh AI bị neo (anchoring).
  const safeFridge = context.fridgeItems.filter(
    (item) => findFridgeItemAllergy(item.itemName, allergies) === null
  );
  const expiringItems = safeFridge
    .filter((item) => item.isExpiringSoon)
    .sort((a, b) => a.daysLeft - b.daysLeft);
  const regularItems = safeFridge
    .filter((item) => !item.isExpiringSoon)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const unitCodes =
    context.availableUnitCodes && context.availableUnitCodes.length > 0
      ? context.availableUnitCodes
      : DEFAULT_UNIT_CODES;

  const dietText = context.dietType
    ? (DIET_LABELS[context.dietType] ?? context.dietType)
    : DIET_LABELS.balanced;

  const itemSchema = `{
  "title": "Tên món ăn",
  "description": "Mô tả ngắn 1 câu",
  "prepMinutes": 25,
  "servings": ${context.servings},
  "ingredients": [{ "name": "Tên nguyên liệu", "quantity": 300, "unitCode": "g" }],
  "steps": ["Bước 1", "Bước 2"],
  "allergenTags": ["ten-chat-di-ung-neu-co"]
}`;
  const schemaBlock = options.wrapInObject
    ? `{
  "suggestions": [${itemSchema}]
}`
    : `[${itemSchema}]`;
  const rootRule = options.wrapInObject
    ? 'Chỉ trả về một đối tượng JSON hợp lệ dạng {"suggestions": [...]} (không thêm markdown, không giải thích ngoài JSON).'
    : "Chỉ trả về JSON hợp lệ dạng mảng object (không thêm markdown, không giải thích ngoài JSON).";

  const systemLines = [
    "Bạn là trợ lý ẩm thực gia đình Việt Nam, chuyên đề xuất món ăn thực tế, dễ nấu từ tủ lạnh thật và đặt an toàn dị ứng lên hàng đầu.",
    "QUY TẮC BẮT BUỘC:",
    `1. ${rootRule}`,
    `2. Đề xuất ${requestCount} món ăn khác nhau (chỉ ít hơn nếu tủ lạnh quá hạn chế) để hệ thống chọn ra tối đa ${targetCount} món tối ưu và an toàn nhất.`,
    "3. Tuyệt đối KHÔNG dùng bất kỳ nguyên liệu hay gia vị nào thuộc danh sách dị ứng — bao gồm cả trong tên món, mô tả, nguyên liệu và từng bước chế biến.",
    ...(substitutionHint ? [`4. Quy tắc thay thế gia vị: ${substitutionHint}`] : []),
    "5. Bám sát nguyên liệu an toàn hiện có trong tủ lạnh; hạn chế bịa nguyên liệu đắt tiền hoặc khó kiếm.",
    context.prioritizeExpiring
      ? "6. Ưu tiên cao nhất các nguyên liệu sắp hết hạn (<= 3 ngày): mỗi món nên tận dụng ít nhất 1 nguyên liệu sắp hết hạn nếu có."
      : "6. Cân bằng giữa nguyên liệu hiện có và khẩu vị yêu cầu.",
    `7. Chỉ dùng unitCode thuộc nhóm: ${unitCodes.join(", ")}.`,
    "8. Trước khi trả JSON, tự rà lại từng món và từng bước làm để đảm bảo không vô tình nêm hoặc nhắc tới chất gây dị ứng.",
    `9. Schema mỗi phần tử:\n${schemaBlock}`,
  ];

  const userSections: string[] = [];

  if (expiringItems.length > 0) {
    userSections.push(
      `NGUYÊN LIỆU SẮP HẾT HẠN (<= 3 ngày, ưu tiên dùng trước):\n${expiringItems.map(formatFridgeLine).join("\n")}`
    );
  }

  userSections.push(
    regularItems.length > 0
      ? `NGUYÊN LIỆU CÒN HẠN KHÁC TRONG TỦ:\n${regularItems.map(formatFridgeLine).join("\n")}`
      : expiringItems.length === 0
        ? "NGUYÊN LIỆU HIỆN CÓ TRONG TỦ LẠNH:\n(Không có nguyên liệu an toàn khả dụng — hãy gợi ý món đơn giản phù hợp ràng buộc)"
        : "NGUYÊN LIỆU CÒN HẠN KHÁC TRONG TỦ:\n(Không có thêm)"
  );

  const constraintLines = [
    `- Khẩu vị / phong cách ưu tiên: ${context.cuisinePreference}`,
    `- Chế độ ăn / dinh dưỡng: ${dietText}`,
    `- Số khẩu phần: ${context.servings}`,
    `- Thời gian nấu tối đa: ${context.maxPrepMinutes} phút`,
    `- Ưu tiên tận dụng đồ sắp hết hạn (<= 3 ngày): ${context.prioritizeExpiring ? "CÓ" : "KHÔNG"}`,
    `- DỊ ỨNG TUYỆT ĐỐI TRÁNH: ${allergyDescriptions.length > 0 ? allergyDescriptions.join("; ") : "Không có"}`,
  ];
  userSections.push(`RÀNG BUỘC BỮA ĂN:\n${constraintLines.join("\n")}`);

  if (context.recentMealTitles && context.recentMealTitles.length > 0) {
    userSections.push(
      `TRÁNH LẶP CÁC MÓN ĐÃ/SẮP NẤU GẦN ĐÂY:\n${context.recentMealTitles.map((t) => `- ${t}`).join("\n")}`
    );
  }

  if (context.favoriteRecipeTitles && context.favoriteRecipeTitles.length > 0) {
    userSections.push(
      `MÓN YÊU THÍCH THAM KHẢO KHẨU VỊ (gợi ý mềm, không ép trùng):\n${context.favoriteRecipeTitles.map((t) => `- ${t}`).join("\n")}`
    );
  }

  if (options.feedback?.trim()) {
    userSections.push(
      `LƯU Ý SỬA LỖI TỪ LƯỢT TRƯỚC (BẮT BUỘC TUÂN THỦ):\n${options.feedback.trim()}`
    );
  }

  return {
    systemInstruction: systemLines.join("\n"),
    userPrompt: userSections.join("\n\n"),
  };
}
