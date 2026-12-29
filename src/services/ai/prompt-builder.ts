import type { RecommendationContext } from "./types";

const DIET_LABELS: Record<string, string> = {
  balanced: "Cân bằng dinh dưỡng gia đình",
  "eat-clean": "Eat Clean (lành mạnh, ít dầu mỡ, ưu tiên rau xanh và đạm nạc)",
  vegetarian: "Ăn chay (tuyệt đối không dùng thịt, cá, hải sản)",
  "low-carb": "Ít tinh bột (Low-carb, hạn chế cơm, bún, mì, đường)",
  "high-protein": "Giàu đạm (ưu tiên thịt nạc, trứng, đậu hũ, cá)",
};

export interface PromptOptions {
  /** Một số API OpenAI-compatible bắt buộc JSON root là object thay vì mảng. */
  wrapInObject?: boolean;
}

export function buildRecommendationPrompt(
  context: RecommendationContext,
  options: PromptOptions = {}
): string {
  const inventoryLines = context.fridgeItems
    .map((item) => {
      const flag = item.isExpiringSoon
        ? ` [SẮP HẾT HẠN: còn ${item.daysLeft} ngày]`
        : ` [còn ${item.daysLeft} ngày]`;
      return `- ${item.itemName}: ${item.quantity} ${item.unitCode}${flag}`;
    })
    .join("\n");

  const allergyText = context.allergies.length > 0 ? context.allergies.join(", ") : "Không có";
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
    ? '- Chỉ trả về một đối tượng JSON hợp lệ dạng {"suggestions": [...]} (không thêm markdown, không giải thích ngoài JSON).'
    : "- Chỉ trả về JSON hợp lệ dạng mảng object (không thêm markdown, không giải thích ngoài JSON).";

  return `Bạn là trợ lý ẩm thực gia đình Việt Nam. Hãy đề xuất tối đa 4 món ăn thực tế, dễ nấu dựa trên thực phẩm hiện có trong tủ lạnh dưới đây.

NGUYÊN LIỆU HIỆN CÓ TRONG TỦ LẠNH:
${inventoryLines || "(Tủ lạnh đang trống)"}

RÀNG BUỘC BẮT BUỘC:
- Khẩu vị / phong cách ưu tiên: ${context.cuisinePreference}
- Chế độ ăn / dinh dưỡng: ${dietText}
- Số khẩu phần: ${context.servings}
- Thời gian nấu tối đa: ${context.maxPrepMinutes} phút
- Dị ứng tuyệt đối TRÁNH (không dùng dưới bất kỳ dạng nào): ${allergyText}
- Ưu tiên tận dụng đồ sắp hết hạn (<= 3 ngày): ${context.prioritizeExpiring ? "CÓ" : "KHÔNG"}

QUY TẮC ĐẦU RA:
${rootRule}
- Bám sát nguyên liệu thực có trong tủ lạnh; hạn chế bịa nguyên liệu lạ.
- Sử dụng unitCode thuộc nhóm: g, kg, ml, l, qua, bo, goi, hop, muong, cu.
- Schema mỗi phần tử:
${schemaBlock}`;
}
