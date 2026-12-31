import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  aiRecommendationCache,
  householdAiProviderSelection,
  householdAiProviders,
} from "@/db/schema";
import {
  decryptSecret,
  EncryptionConfigError,
  encryptSecret,
  getSecretLast4,
  isSecretUsingCurrentKey,
  maskSecret,
} from "@/lib/ai-key-crypto";
import type { AuthContext } from "@/lib/auth";
import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { UnsafeUrlError, validateOutboundUrl } from "@/lib/ssrf";
import {
  getProviderErrorMessage,
  getSafeErrorCode,
  ProviderError,
} from "@/services/ai/provider-errors";
import { createEnvDefaultStrategy, createProviderStrategy } from "@/services/ai/provider-factory";
import type {
  AiProviderKind,
  IRecommendationStrategy,
  RecommendationContext,
} from "@/services/ai/types";
import { isAiProviderKind } from "@/services/ai/types";

export interface HouseholdAiProviderView {
  id: string;
  displayName: string;
  kind: AiProviderKind;
  baseUrl: string | null;
  baseUrlHost: string | null;
  model: string;
  hasApiKey: boolean;
  apiKeyMask: string;
  updatedAt: string;
}

export interface SaveHouseholdProviderInput {
  displayName: string;
  kind: AiProviderKind;
  baseUrl?: string | null;
  model: string;
  apiKey?: string | null;
}

export interface TestProviderInput {
  providerId?: string | null;
  kind: AiProviderKind;
  baseUrl?: string | null;
  model: string;
  apiKey?: string | null;
}

function toView(row: {
  id: string;
  displayName: string;
  kind: string;
  baseUrl: string | null;
  model: string;
  apiKeyCiphertext: string | null;
  apiKeyLast4: string | null;
  updatedAt: Date;
}): HouseholdAiProviderView {
  const kind: AiProviderKind = row.kind === "openai_compatible" ? "openai_compatible" : "gemini";
  let baseUrlHost: string | null = null;
  if (row.baseUrl) {
    try {
      baseUrlHost = new URL(row.baseUrl).host;
    } catch {
      baseUrlHost = null;
    }
  }
  return {
    id: row.id,
    displayName: row.displayName,
    kind,
    baseUrl: row.baseUrl,
    baseUrlHost,
    model: row.model,
    hasApiKey: Boolean(row.apiKeyCiphertext),
    apiKeyMask: maskSecret(row.apiKeyLast4),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getHouseholdProvidersOverview(auth: AuthContext & { householdId: string }) {
  const canManage = auth.householdRole === "owner" || auth.role === "admin";
  const [allProviders, activeProviderId] = await Promise.all([
    listHouseholdProviders(auth.householdId),
    getActiveHouseholdProviderId(auth.householdId),
  ]);
  const providers = canManage
    ? allProviders
    : allProviders.filter((provider) => provider.id === activeProviderId);
  return {
    providers: canManage
      ? providers
      : providers.map((provider) => ({ ...provider, baseUrl: null })),
    activeProviderId,
    systemDefault: getSystemDefaultProviderInfo(),
    canManage,
  };
}

export async function listHouseholdProviders(
  householdId: string
): Promise<HouseholdAiProviderView[]> {
  const rows = await db
    .select({
      id: householdAiProviders.id,
      displayName: householdAiProviders.displayName,
      kind: householdAiProviders.kind,
      baseUrl: householdAiProviders.baseUrl,
      model: householdAiProviders.model,
      apiKeyCiphertext: householdAiProviders.apiKeyCiphertext,
      apiKeyLast4: householdAiProviders.apiKeyLast4,
      updatedAt: householdAiProviders.updatedAt,
    })
    .from(householdAiProviders)
    .where(eq(householdAiProviders.householdId, householdId))
    .orderBy(householdAiProviders.displayName);

  return rows.map(toView);
}

/**
 * `null` means the built-in Gemini provider is selected. On first read after the
 * primary/backup schema, adopt the old primary provider once to preserve behavior.
 */
export async function getActiveHouseholdProviderId(householdId: string): Promise<string | null> {
  const [selection] = await db
    .select({ providerId: householdAiProviderSelection.providerId })
    .from(householdAiProviderSelection)
    .where(eq(householdAiProviderSelection.householdId, householdId))
    .limit(1);
  if (selection) return selection.providerId;

  const [legacyPrimary] = await db
    .select({ id: householdAiProviders.id })
    .from(householdAiProviders)
    .where(
      and(
        eq(householdAiProviders.householdId, householdId),
        eq(householdAiProviders.legacyRole, "primary"),
        eq(householdAiProviders.enabled, true)
      )
    )
    .limit(1);

  if (!legacyPrimary) return null;

  await db
    .insert(householdAiProviderSelection)
    .values({ householdId, providerId: legacyPrimary.id })
    .onConflictDoNothing();

  const [adopted] = await db
    .select({ providerId: householdAiProviderSelection.providerId })
    .from(householdAiProviderSelection)
    .where(eq(householdAiProviderSelection.householdId, householdId))
    .limit(1);
  return adopted?.providerId ?? null;
}

async function invalidateHouseholdCache(householdId: string): Promise<void> {
  try {
    await db
      .delete(aiRecommendationCache)
      .where(eq(aiRecommendationCache.householdId, householdId));
  } catch {
    console.error("[AI_CACHE_INVALIDATION_ERROR] Could not invalidate household AI cache");
  }
}

export function getSystemDefaultProviderInfo(): {
  available: boolean;
  model: string | null;
  displayName: string;
} {
  return {
    available: Boolean(env.GEMINI_API_KEY),
    model: env.GEMINI_API_KEY ? env.GEMINI_MODEL : null,
    displayName: "Gemini của ứng dụng",
  };
}

function assertValidBaseUrlForSave(baseUrl: string | null | undefined): string {
  if (!baseUrl?.trim()) {
    throw new AppError(400, "VALIDATION_ERROR", "Vui lòng nhập URL endpoint cho provider.");
  }
  try {
    const url = validateOutboundUrl(baseUrl, {
      allowPrivate: env.AI_ALLOW_PRIVATE_ENDPOINTS,
    });
    if (url.search) {
      throw new UnsafeUrlError("URL endpoint không được chứa query parameter hoặc API key.");
    }
    return url.toString().replace(/\/$/, "");
  } catch (err) {
    if (err instanceof UnsafeUrlError) {
      throw new AppError(400, "UNSAFE_PROVIDER_URL", err.message);
    }
    throw err;
  }
}

export async function upsertHouseholdProvider(
  householdId: string,
  providerId: string | null,
  input: SaveHouseholdProviderInput,
  userId: string
): Promise<HouseholdAiProviderView> {
  const existing = providerId
    ? (
        await db
          .select()
          .from(householdAiProviders)
          .where(
            and(
              eq(householdAiProviders.householdId, householdId),
              eq(householdAiProviders.id, providerId)
            )
          )
          .limit(1)
      )[0]
    : undefined;

  if (providerId && !existing) {
    throw new AppError(404, "NOT_FOUND", "Không tìm thấy cấu hình nhà cung cấp AI.");
  }

  const normalizedBaseUrl =
    input.kind === "openai_compatible" ? assertValidBaseUrlForSave(input.baseUrl) : null;
  const newKey = input.apiKey?.trim() ?? "";
  let ciphertext: string | null = null;
  let last4: string | null = null;

  if (newKey) {
    try {
      ciphertext = encryptSecret(newKey);
    } catch (err) {
      if (err instanceof EncryptionConfigError) {
        throw new AppError(
          503,
          "AI_ENCRYPTION_NOT_CONFIGURED",
          "Máy chủ chưa cấu hình khóa mã hóa AI_CONFIG_ENCRYPTION_KEY."
        );
      }
      throw err;
    }
    last4 = getSecretLast4(newKey);
  } else if (existing && existing.kind === input.kind) {
    ciphertext = existing.apiKeyCiphertext;
    last4 = existing.apiKeyLast4;
  }

  if (input.kind === "gemini" && !ciphertext) {
    throw new AppError(400, "API_KEY_REQUIRED", "Gemini cần có API key.");
  }

  const values = {
    displayName: input.displayName.trim(),
    kind: input.kind,
    baseUrl: normalizedBaseUrl,
    model: input.model.trim(),
    apiKeyCiphertext: ciphertext,
    apiKeyLast4: last4,
    updatedAt: new Date(),
  };

  const [saved] = existing
    ? await db
        .update(householdAiProviders)
        .set(values)
        .where(
          and(
            eq(householdAiProviders.householdId, householdId),
            eq(householdAiProviders.id, existing.id)
          )
        )
        .returning({
          id: householdAiProviders.id,
          displayName: householdAiProviders.displayName,
          kind: householdAiProviders.kind,
          baseUrl: householdAiProviders.baseUrl,
          model: householdAiProviders.model,
          apiKeyCiphertext: householdAiProviders.apiKeyCiphertext,
          apiKeyLast4: householdAiProviders.apiKeyLast4,
          updatedAt: householdAiProviders.updatedAt,
        })
    : await db
        .insert(householdAiProviders)
        .values({ householdId, createdBy: userId, ...values })
        .returning({
          id: householdAiProviders.id,
          displayName: householdAiProviders.displayName,
          kind: householdAiProviders.kind,
          baseUrl: householdAiProviders.baseUrl,
          model: householdAiProviders.model,
          apiKeyCiphertext: householdAiProviders.apiKeyCiphertext,
          apiKeyLast4: householdAiProviders.apiKeyLast4,
          updatedAt: householdAiProviders.updatedAt,
        });

  await invalidateHouseholdCache(householdId);
  return toView(saved);
}

export async function deleteHouseholdProvider(
  householdId: string,
  providerId: string
): Promise<void> {
  const [deleted] = await db
    .delete(householdAiProviders)
    .where(
      and(
        eq(householdAiProviders.householdId, householdId),
        eq(householdAiProviders.id, providerId)
      )
    )
    .returning({ id: householdAiProviders.id });

  if (!deleted) {
    throw new AppError(404, "NOT_FOUND", "Không tìm thấy cấu hình nhà cung cấp AI.");
  }
  await invalidateHouseholdCache(householdId);
}

export async function selectHouseholdProvider(
  householdId: string,
  providerId: string | null
): Promise<void> {
  if (providerId) {
    const [provider] = await db
      .select({ id: householdAiProviders.id })
      .from(householdAiProviders)
      .where(
        and(
          eq(householdAiProviders.householdId, householdId),
          eq(householdAiProviders.id, providerId)
        )
      )
      .limit(1);
    if (!provider) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy nhà cung cấp AI trong gia đình.");
    }
  }

  await db
    .insert(householdAiProviderSelection)
    .values({ householdId, providerId, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: householdAiProviderSelection.householdId,
      set: { providerId, updatedAt: new Date() },
    });
  await invalidateHouseholdCache(householdId);
}

export async function resolveHouseholdStrategy(
  householdId: string
): Promise<IRecommendationStrategy | null> {
  const activeProviderId = await getActiveHouseholdProviderId(householdId);
  if (!activeProviderId) return createEnvDefaultStrategy();

  const [row] = await db
    .select()
    .from(householdAiProviders)
    .where(
      and(
        eq(householdAiProviders.householdId, householdId),
        eq(householdAiProviders.id, activeProviderId)
      )
    )
    .limit(1);
  if (!row || !isAiProviderKind(row.kind)) {
    console.error("[AI_CONFIG] Provider đang chọn không hợp lệ.");
    return null;
  }

  let apiKey = "";
  if (row.apiKeyCiphertext) {
    try {
      apiKey = decryptSecret(row.apiKeyCiphertext);
      if (!isSecretUsingCurrentKey(row.apiKeyCiphertext)) {
        try {
          await db
            .update(householdAiProviders)
            .set({ apiKeyCiphertext: encryptSecret(apiKey) })
            .where(eq(householdAiProviders.id, row.id));
        } catch {
          console.error(`[AI_CONFIG] Không thể bọc lại API key cho provider ${row.id}`);
        }
      }
    } catch {
      console.error("[AI_CONFIG] Không thể giải mã API key của provider đang chọn.");
      return null;
    }
  }

  try {
    return createProviderStrategy({
      kind: row.kind,
      model: row.model,
      baseUrl: row.baseUrl,
      apiKey,
      displayName: row.displayName,
      configId: row.id,
      configVersion: row.updatedAt.toISOString(),
    });
  } catch (err) {
    console.error(`[AI_CONFIG] Cấu hình provider không hợp lệ: ${getSafeErrorCode(err)}`);
    return null;
  }
}

const CONNECTION_TEST_CONTEXT: RecommendationContext = {
  householdId: "00000000-0000-0000-0000-000000000000",
  fridgeItems: [
    {
      id: "test-1",
      itemName: "Trứng gà",
      normalizedName: "trung ga",
      quantity: 2,
      unitCode: "qua",
      expiryDate: "2099-01-01",
      daysLeft: 3,
      isExpiringSoon: true,
    },
    {
      id: "test-2",
      itemName: "Cà chua",
      normalizedName: "ca chua",
      quantity: 200,
      unitCode: "g",
      expiryDate: "2099-01-01",
      daysLeft: 3,
      isExpiringSoon: true,
    },
  ],
  servings: 2,
  maxPrepMinutes: 20,
  cuisinePreference: "Việt Nam",
  dietType: "balanced",
  prioritizeExpiring: true,
  allergies: ["đậu phộng"],
};

export interface TestProviderResult {
  latencyMs: number;
  sampleCount: number;
}

export async function testProviderConnection(
  householdId: string,
  input: TestProviderInput
): Promise<TestProviderResult> {
  const normalizedBaseUrl =
    input.kind === "openai_compatible" ? assertValidBaseUrlForSave(input.baseUrl) : null;

  let apiKey = input.apiKey?.trim() ?? "";
  let configId: string | null = null;
  if (!apiKey && input.providerId) {
    const [existing] = await db
      .select()
      .from(householdAiProviders)
      .where(
        and(
          eq(householdAiProviders.householdId, householdId),
          eq(householdAiProviders.id, input.providerId)
        )
      )
      .limit(1);
    if (existing && existing.kind === input.kind && existing.apiKeyCiphertext) {
      try {
        apiKey = decryptSecret(existing.apiKeyCiphertext);
        configId = existing.id;
      } catch {
        throw new AppError(
          500,
          "AI_KEY_DECRYPTION_FAILED",
          "Không thể đọc API key đã lưu. Vui lòng nhập lại khóa."
        );
      }
    }
  }

  if (input.kind === "gemini" && !apiKey) {
    throw new AppError(400, "API_KEY_REQUIRED", "Gemini cần có API key.");
  }

  let strategy: IRecommendationStrategy;
  try {
    strategy = createProviderStrategy({
      kind: input.kind,
      model: input.model.trim(),
      baseUrl: normalizedBaseUrl,
      apiKey,
      displayName: "Kiểm tra kết nối",
      configId,
    });
  } catch (err) {
    throw new AppError(400, getSafeErrorCode(err), getProviderErrorMessage(err));
  }

  const start = Date.now();
  try {
    const raw = await strategy.recommend(CONNECTION_TEST_CONTEXT);
    if (!raw || raw.length === 0) {
      throw new ProviderError("PROVIDER_BAD_RESPONSE", "Provider returned no suggestions");
    }
    return { latencyMs: Date.now() - start, sampleCount: raw.length };
  } catch (err) {
    const code = getSafeErrorCode(err);
    const isConfigError = code === "PROVIDER_UNSAFE_URL" || code === "PROVIDER_NOT_CONFIGURED";
    const detail = err instanceof ProviderError ? err.detail : undefined;
    throw new AppError(
      isConfigError ? 400 : 502,
      code,
      getProviderErrorMessage(err),
      detail ? { providerDetail: detail } : undefined
    );
  }
}
