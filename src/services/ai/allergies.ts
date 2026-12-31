import { normalizeText } from "@/lib/utils";

export interface AllergyRule {
  /** Khóa đã chuẩn hóa không dấu để tra cứu */
  key: string;
  /** Danh sách tiếng Việt có dấu hiển thị rõ ràng trong prompt cho AI */
  promptExamples: string[];
  /** Từ đơn âm dễ đụng nghĩa khi bỏ dấu (vd sò/sơ, lạc/lắc, trứng/trụng, cua/của, cá/cà) — khớp có dấu */
  accentSensitiveTerms: string[];
  /** Cụm nhiều âm tiết hoặc từ tiếng Anh ít đụng nghĩa — khớp trên chuỗi đã bỏ dấu */
  looseNormalizedTerms: string[];
}

export interface AllergyConflict {
  allergy: string;
  matchedTerm: string;
  field: "title" | "tag" | "ingredient" | "description" | "step";
}

export interface AllergyScanInput {
  title?: string;
  description?: string;
  allergenTags?: string[];
  ingredients?: string[];
  steps?: string[];
}

const ALLERGY_RULES: AllergyRule[] = [
  {
    key: "hai san",
    promptExamples: [
      "tôm",
      "cua",
      "ghẹ",
      "mực",
      "nghêu",
      "sò",
      "hàu",
      "ốc",
      "mọi loại cá",
      "nước mắm",
      "mắm tôm",
      "mắm ruốc",
    ],
    accentSensitiveTerms: [
      "tôm",
      "cua",
      "ghẹ",
      "mực",
      "nghêu",
      "sò",
      "hàu",
      "ốc",
      "cá",
      "hải sản",
      "nước mắm",
      "mắm tôm",
      "mắm ruốc",
    ],
    looseNormalizedTerms: [
      "hai san",
      "nuoc mam",
      "mam tom",
      "mam ruoc",
      "ca hoi",
      "ca thu",
      "ca loc",
      "ca basa",
      "ca ngu",
      "ca chep",
      "ca ro",
      "ca tram",
      "ca dieu hong",
      "ca trich",
      "ca nuc",
      "ca com",
      "tom su",
      "tom tuoi",
      "tom hum",
      "muc ong",
      "muc tuoi",
      "shrimp",
      "prawn",
      "crab",
      "squid",
      "salmon",
      "seafood",
      "fish sauce",
    ],
  },
  {
    key: "dong vat co vo",
    promptExamples: ["tôm", "cua", "ghẹ", "mực", "nghêu", "sò", "hàu", "ốc", "mắm tôm", "mắm ruốc"],
    accentSensitiveTerms: [
      "tôm",
      "cua",
      "ghẹ",
      "mực",
      "nghêu",
      "sò",
      "hàu",
      "ốc",
      "mắm tôm",
      "mắm ruốc",
    ],
    looseNormalizedTerms: [
      "dong vat co vo",
      "mam tom",
      "mam ruoc",
      "tom su",
      "tom tuoi",
      "shrimp",
      "crab",
      "shellfish",
    ],
  },
  {
    key: "dau phong",
    promptExamples: ["đậu phộng", "lạc", "dầu phộng", "bơ đậu phộng"],
    accentSensitiveTerms: ["đậu phộng", "lạc", "dầu phộng", "bơ đậu phộng"],
    looseNormalizedTerms: ["dau phong", "dau lac", "bo dau phong", "peanut"],
  },
  {
    key: "sua",
    promptExamples: ["sữa", "phô mai", "bơ sữa", "bơ lạt", "kem sữa", "sữa chua"],
    accentSensitiveTerms: ["sữa", "phô mai", "bơ sữa", "bơ lạt", "kem sữa", "sữa chua"],
    looseNormalizedTerms: [
      "sua tuoi",
      "sua chua",
      "sua dac",
      "pho mai",
      "bo sua",
      "bo lat",
      "kem sua",
      "milk",
      "cheese",
      "butter",
      "yogurt",
      "dairy",
    ],
  },
  {
    key: "trung",
    promptExamples: ["trứng gà", "trứng vịt", "trứng cút", "mayonnaise"],
    accentSensitiveTerms: ["trứng", "mayonnaise"],
    looseNormalizedTerms: ["trung ga", "trung vit", "trung cut", "egg", "mayonnaise"],
  },
  {
    key: "gluten",
    promptExamples: ["gluten", "bột mì", "mì Ý", "bánh mì", "mì gói"],
    accentSensitiveTerms: ["gluten", "bột mì", "mì ý", "bánh mì", "mì gói"],
    looseNormalizedTerms: ["gluten", "bot mi", "mi y", "banh mi", "mi goi", "wheat", "spaghetti"],
  },
  {
    key: "dau nanh",
    promptExamples: ["đậu nành", "đậu hũ", "đậu phụ", "nước tương", "xì dầu"],
    accentSensitiveTerms: ["đậu nành", "đậu hũ", "đậu phụ", "nước tương", "xì dầu", "tofu"],
    looseNormalizedTerms: ["dau nanh", "dau hu", "dau phu", "nuoc tuong", "xi dau", "soy", "tofu"],
  },
  {
    key: "cac loai hat",
    promptExamples: ["hạnh nhân", "óc chó", "hạt điều", "hạt dẻ"],
    accentSensitiveTerms: ["hạnh nhân", "óc chó", "hạt điều", "hạt dẻ"],
    looseNormalizedTerms: [
      "hanh nhan",
      "oc cho",
      "hat dieu",
      "hat de",
      "almond",
      "walnut",
      "cashew",
    ],
  },
];

const RULE_BY_KEY = new Map(ALLERGY_RULES.map((rule) => [rule.key, rule]));

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsNormalizedTerm(haystack: string, term: string): boolean {
  if (!haystack || !term) return false;
  const pattern = new RegExp(`(?:^|\\s)${escapeRegExp(term)}(?:\\s|$)`);
  return pattern.test(haystack);
}

function containsUnicodeTerm(lowerText: string, lowerTerm: string): boolean {
  if (!lowerText || !lowerTerm) return false;
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRegExp(lowerTerm)}(?![\\p{L}\\p{N}])`,
    "u"
  );
  return pattern.test(lowerText);
}

function resolveRule(rawAllergy: string): AllergyRule | null {
  const norm = normalizeText(rawAllergy);
  if (!norm) return null;
  const direct = RULE_BY_KEY.get(norm);
  if (direct) return direct;

  // Hỗ trợ alias đơn lẻ thuộc 1 nhóm cụ thể (vd "tôm" -> giữ đúng phạm vi "tôm", không mở rộng cả "hải sản")
  return null;
}

/** Chuẩn hóa, loại bỏ trùng lặp không phân biệt hoa/thường/dấu nhưng giữ nhãn hiển thị đầu tiên. */
export function normalizeAllergies(rawAllergies: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of rawAllergies) {
    const cleaned = raw.trim().replace(/\s+/g, " ");
    const key = normalizeText(cleaned);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}

/** Mô tả dị ứng kèm các biến thể/gia vị ẩn tiếng Việt để gửi rõ ràng cho AI. */
export function describeAllergiesForPrompt(allergies: string[]): string[] {
  return normalizeAllergies(allergies).map((allergy) => {
    const rule = resolveRule(allergy);
    if (!rule) return allergy;
    return `${allergy} (tránh tuyệt đối cả: ${rule.promptExamples.join(", ")})`;
  });
}

/** Gợi ý gia vị thay thế thực tế cho bếp Việt khi kiêng nhóm gia vị phổ biến. */
export function buildAllergySubstitutionHint(allergies: string[]): string | null {
  const keys = new Set(normalizeAllergies(allergies).map((a) => normalizeText(a)));
  const avoidSeafood = keys.has("hai san") || keys.has("ca");
  const avoidSoy = keys.has("dau nanh") || keys.has("nuoc tuong");

  if (avoidSeafood && avoidSoy) {
    return "Không được dùng cả nước mắm lẫn nước tương/xì dầu. Hãy nêm bằng muối, tiêu, đường, hành, tỏi, chanh hoặc hạt nêm chay không từ đậu nành.";
  }
  if (avoidSeafood) {
    return "Tuyệt đối KHÔNG nêm nước mắm, mắm tôm hay mắm ruốc (kể cả trong phần các bước làm). Hãy thay bằng nước tương (xì dầu), muối, tiêu hoặc hạt nêm.";
  }
  if (avoidSoy) {
    return "Không dùng nước tương, xì dầu hay đậu hũ. Hãy nêm bằng muối, tiêu hoặc nước mắm.";
  }
  return null;
}

function findTermMatchInText(
  rawText: string,
  allergy: string,
  isProseField: boolean
): string | null {
  if (!rawText.trim()) return null;
  const lowerText = rawText.toLowerCase();
  const normText = normalizeText(rawText);
  const normAllergy = normalizeText(allergy);
  const lowerAllergy = allergy.trim().toLowerCase();
  const rule = resolveRule(allergy);

  if (rule) {
    for (const term of rule.accentSensitiveTerms) {
      if (containsUnicodeTerm(lowerText, term.toLowerCase())) {
        return term;
      }
    }
    for (const term of rule.looseNormalizedTerms) {
      if (containsNormalizedTerm(normText, term)) {
        return term;
      }
    }
    return null;
  }

  // Dị ứng tùy chỉnh ngoài từ điển chuẩn
  if (containsUnicodeTerm(lowerText, lowerAllergy)) {
    return allergy;
  }

  // Trong mô tả/bước nấu, từ đơn âm (vd "mè", "bò", "sơ") phải khớp có dấu để tránh dương tính giả.
  const isSingleWord = !normAllergy.includes(" ");
  if (!isProseField || !isSingleWord) {
    if (containsNormalizedTerm(normText, normAllergy)) {
      return allergy;
    }
  }
  return null;
}

/**
 * Kiểm tra dị ứng 2 lớp:
 * - Tên món, nhãn dị ứng và nguyên liệu được quét chặt.
 * - Mô tả và các bước nấu dùng khớp có dấu cho từ đơn âm dễ đụng nghĩa (sò/sơ, lạc/lắc, trứng/trụng, cua/của, cá/cà, ghẹ/ghé, mực/mức, sữa/sửa).
 */
export function findAllergyConflicts(
  input: AllergyScanInput,
  allergies: string[]
): AllergyConflict[] {
  const normalizedList = normalizeAllergies(allergies);
  if (normalizedList.length === 0) return [];

  const fields: Array<{
    field: AllergyConflict["field"];
    texts: string[];
    isProse: boolean;
  }> = [
    { field: "ingredient", texts: input.ingredients ?? [], isProse: false },
    { field: "tag", texts: input.allergenTags ?? [], isProse: false },
    { field: "title", texts: input.title ? [input.title] : [], isProse: false },
    { field: "description", texts: input.description ? [input.description] : [], isProse: true },
    { field: "step", texts: input.steps ?? [], isProse: true },
  ];

  const conflicts: AllergyConflict[] = [];
  for (const allergy of normalizedList) {
    let matched: AllergyConflict | null = null;
    for (const group of fields) {
      for (const text of group.texts) {
        const hit = findTermMatchInText(text, allergy, group.isProse);
        if (hit) {
          matched = { allergy, matchedTerm: hit, field: group.field };
          break;
        }
      }
      if (matched) break;
    }
    if (matched) conflicts.push(matched);
  }
  return conflicts;
}

/** Kiểm tra một nguyên liệu tủ lạnh có vi phạm dị ứng hay không. */
export function findFridgeItemAllergy(itemName: string, allergies: string[]): string | null {
  const [first] = findAllergyConflicts({ ingredients: [itemName] }, allergies);
  return first?.allergy ?? null;
}
