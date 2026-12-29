import { normalizeText } from "@/lib/utils";

export interface CatalogMatchRef {
  id: string;
  normalizedName: string;
  aliases: string[];
}

export interface MatchableIngredient {
  ingredientId?: string | null;
  name: string;
  normalizedName?: string;
}

export interface CatalogAliasIndex {
  byId: Map<string, { id: string; normalizedName: string; aliasNorms: Set<string> }>;
  termToId: Map<string, string>;
}

// Product modifier prefixes that indicate a distinct item (e.g. "bột tỏi" != "tỏi", "sốt cà chua" != "cà chua")
const DISTINCT_PRODUCT_PREFIXES = new Set([
  "sot",
  "bot",
  "dau",
  "nuoc",
  "hat",
  "banh",
  "mut",
  "tra",
  "kem",
  "vien",
  "kho",
]);

export function buildCatalogAliasIndex(catalog: CatalogMatchRef[]): CatalogAliasIndex {
  const byId = new Map<string, { id: string; normalizedName: string; aliasNorms: Set<string> }>();
  const termToId = new Map<string, string>();

  // Pass 1: register canonical normalizedName first so primary names take precedence over aliases
  for (const item of catalog) {
    const norm = item.normalizedName || normalizeText(item.normalizedName);
    const aliasNorms = new Set<string>();
    for (const alias of item.aliases ?? []) {
      const aNorm = normalizeText(alias);
      if (aNorm) aliasNorms.add(aNorm);
    }
    byId.set(item.id, { id: item.id, normalizedName: norm, aliasNorms });
    if (norm && !termToId.has(norm)) {
      termToId.set(norm, item.id);
    }
  }

  // Pass 2: register aliases
  for (const item of catalog) {
    const entry = byId.get(item.id);
    if (!entry) continue;
    for (const aNorm of entry.aliasNorms) {
      if (!termToId.has(aNorm)) {
        termToId.set(aNorm, item.id);
      }
    }
  }

  return { byId, termToId };
}

export function resolveCanonicalIngredientId(
  item: MatchableIngredient,
  index?: CatalogAliasIndex
): string | null {
  if (item.ingredientId) return item.ingredientId;
  if (!index) return null;
  const norm = item.normalizedName || normalizeText(item.name);
  if (!norm) return null;
  return index.termToId.get(norm) ?? null;
}

export function canonicalIngredientKey(
  item: MatchableIngredient,
  index?: CatalogAliasIndex
): string {
  const resolvedId = resolveCanonicalIngredientId(item, index);
  if (resolvedId) return `id:${resolvedId}`;
  const norm = item.normalizedName || normalizeText(item.name);
  return `name:${norm}`;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsWholePhrase(haystack: string, phrase: string): boolean {
  if (!haystack || !phrase) return false;
  const pattern = new RegExp(`(?:^|\\s)${escapeRegExp(phrase)}(?:\\s|$)`);
  return pattern.test(haystack);
}

function hasDistinctProductPrefix(longer: string, shorter: string): boolean {
  if (!longer.endsWith(shorter)) return false;
  const prefix = longer.slice(0, longer.length - shorter.length).trim();
  if (!prefix) return false;
  const firstWord = prefix.split(/\s+/)[0] ?? "";
  return DISTINCT_PRODUCT_PREFIXES.has(firstWord);
}

/**
 * Safe ingredient matching hierarchy (prevents substring false positives like "ca" in "ca rot"
 * and "toi" in "bot toi", while recognizing aliases like "thit bam" <-> "thit heo xay"):
 * 1. Exact ingredientId match (if both sides have canonical IDs)
 * 2. Exact alias-resolved catalog ID match
 * 3. Exact normalizedName equality
 * 4. Multi-word whole-phrase fallback with distinct-product-prefix guard
 */
export function ingredientsMatch(
  a: MatchableIngredient,
  b: MatchableIngredient,
  index?: CatalogAliasIndex
): boolean {
  const idA = resolveCanonicalIngredientId(a, index);
  const idB = resolveCanonicalIngredientId(b, index);

  if (idA && idB) {
    return idA === idB;
  }

  const normA = a.normalizedName || normalizeText(a.name);
  const normB = b.normalizedName || normalizeText(b.name);
  if (!normA || !normB) return false;

  if (normA === normB) return true;

  // Check if one side resolved to a catalog entry whose aliases match the other side exactly
  if (index && idA) {
    const entryA = index.byId.get(idA);
    if (entryA && (entryA.normalizedName === normB || entryA.aliasNorms.has(normB))) {
      return true;
    }
  }
  if (index && idB) {
    const entryB = index.byId.get(idB);
    if (entryB && (entryB.normalizedName === normA || entryB.aliasNorms.has(normA))) {
      return true;
    }
  }

  // Fallback: whole-phrase matching ONLY when shorter phrase has >= 2 words
  // (avoids "ca" matching "ca rot" or "hanh" matching "hanh tay" / "hanh la")
  const [shorter, longer] = normA.length <= normB.length ? [normA, normB] : [normB, normA];
  const shorterWordCount = shorter.split(/\s+/).filter(Boolean).length;

  if (shorterWordCount < 2) {
    return false;
  }

  if (!containsWholePhrase(longer, shorter)) {
    return false;
  }

  // Guard against distinct processed products like "sot ca chua" vs "ca chua" or "bot toi" vs "toi"
  if (hasDistinctProductPrefix(longer, shorter)) {
    return false;
  }

  return true;
}
