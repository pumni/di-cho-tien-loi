import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";

export type AiProviderKind = "gemini" | "openai_compatible";

export interface AiProviderView {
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

export interface AiProvidersResponse {
  providers: AiProviderView[];
  activeProviderId: string | null;
  systemDefault: {
    available: boolean;
    model: string | null;
    displayName: string;
  };
  canManage: boolean;
}

export interface SaveAiProviderInput {
  displayName?: string;
  kind: AiProviderKind;
  baseUrl?: string | null;
  model: string;
  apiKey?: string;
}

export interface TestAiProviderInput extends SaveAiProviderInput {
  providerId?: string;
}

export interface TestAiProviderResult {
  latencyMs: number;
  sampleCount: number;
}

export const aiProvidersQueryOptions = queryOptions({
  queryKey: queryKeys.aiProviders(),
  queryFn: ({ signal }) => apiFetch<AiProvidersResponse>("/api/ai/providers", { signal }),
  staleTime: 30_000,
});

function invalidateProviderQuery(queryClient: ReturnType<typeof useQueryClient>) {
  return queryClient.invalidateQueries({ queryKey: queryKeys.aiProviders() });
}

export function useAiProviders() {
  return useQuery(aiProvidersQueryOptions);
}

export function useCreateAiProviderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveAiProviderInput) =>
      apiFetch<AiProviderView>("/api/ai/providers", { method: "POST", json: input }),
    onSuccess: () => invalidateProviderQuery(queryClient),
  });
}

export function useUpdateAiProviderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: SaveAiProviderInput & { id: string }) =>
      apiFetch<AiProviderView>(`/api/ai/providers/${id}`, { method: "PATCH", json: input }),
    onSuccess: () => invalidateProviderQuery(queryClient),
  });
}

export function useDeleteAiProviderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ id: string }>(`/api/ai/providers/${id}`, { method: "DELETE" }),
    onSuccess: () => invalidateProviderQuery(queryClient),
  });
}

export function useSelectAiProviderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (providerId: string | null) =>
      apiFetch<{ providerId: string | null }>("/api/ai/providers/active", {
        method: "PUT",
        json: { providerId },
      }),
    onSuccess: () => invalidateProviderQuery(queryClient),
  });
}

export function useTestAiProviderMutation() {
  return useMutation({
    mutationFn: (input: TestAiProviderInput) =>
      apiFetch<TestAiProviderResult>("/api/ai/providers/test", { method: "POST", json: input }),
  });
}
