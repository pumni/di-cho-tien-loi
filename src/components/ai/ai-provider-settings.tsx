"use client";

import { CheckCircle2, KeyRound, Pencil, Plus, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import {
  type AiProviderKind,
  type AiProviderView,
  type SaveAiProviderInput,
  useAiProviders,
  useCreateAiProviderMutation,
  useDeleteAiProviderMutation,
  useSelectAiProviderMutation,
  useTestAiProviderMutation,
  useUpdateAiProviderMutation,
} from "@/hooks/queries/use-ai-providers";
import { ApiError, getApiErrorMessage } from "@/lib/api-client";

const KIND_OPTIONS: Array<{ value: AiProviderKind; label: string }> = [
  { value: "openai_compatible", label: "OpenAI-compatible" },
  { value: "gemini", label: "Google Gemini" },
];

function kindLabel(kind: AiProviderKind) {
  return kind === "gemini" ? "Google Gemini" : "OpenAI-compatible";
}

function ProviderSummary({ provider }: { provider: AiProviderView }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <span className="font-medium text-foreground">{kindLabel(provider.kind)}</span>
      <span>·</span>
      <span className="font-mono">{provider.model}</span>
      {provider.baseUrlHost && (
        <>
          <span>·</span>
          <span className="font-mono">{provider.baseUrlHost}</span>
        </>
      )}
      <span>·</span>
      <span className="inline-flex items-center gap-1">
        <KeyRound className="size-3" />
        {provider.apiKeyMask}
      </span>
    </div>
  );
}

function ProviderEditorDialog({
  open,
  provider,
  onOpenChange,
}: {
  open: boolean;
  provider: AiProviderView | null;
  onOpenChange: (open: boolean) => void;
}) {
  const createMutation = useCreateAiProviderMutation();
  const updateMutation = useUpdateAiProviderMutation();
  const testMutation = useTestAiProviderMutation();
  const [displayName, setDisplayName] = useState(provider?.displayName ?? "");
  const [kind, setKind] = useState<AiProviderKind>(provider?.kind ?? "openai_compatible");
  const [baseUrl, setBaseUrl] = useState(provider?.baseUrl ?? "");
  const [model, setModel] = useState(provider?.model ?? "");
  const [apiKey, setApiKey] = useState("");
  const [connectionResult, setConnectionResult] = useState<
    { status: "success"; message: string } | { status: "error"; message: string } | null
  >(null);
  const busy = createMutation.isPending || updateMutation.isPending || testMutation.isPending;

  async function handleTest() {
    setConnectionResult(null);
    if (!model.trim()) {
      setConnectionResult({
        status: "error",
        message: "Vui lòng nhập model ID trước khi kiểm tra.",
      });
      return;
    }
    if (kind === "openai_compatible" && !baseUrl.trim()) {
      setConnectionResult({
        status: "error",
        message: "Vui lòng nhập URL endpoint trước khi kiểm tra.",
      });
      return;
    }
    const existingGeminiKey = provider?.kind === "gemini" && provider.hasApiKey;
    if (kind === "gemini" && !apiKey.trim() && !existingGeminiKey) {
      setConnectionResult({ status: "error", message: "Vui lòng nhập API key cho Gemini." });
      return;
    }
    try {
      const result = await testMutation.mutateAsync({
        providerId: provider?.id,
        kind,
        baseUrl: kind === "openai_compatible" ? baseUrl.trim() : null,
        model: model.trim(),
        apiKey: apiKey.trim() || undefined,
      });
      setConnectionResult({
        status: "success",
        message: `Kết nối thành công. Nhận ${result.sampleCount} gợi ý mẫu trong ${result.latencyMs} ms.`,
      });
    } catch (error) {
      const baseMessage = getApiErrorMessage(error, "Không thể kết nối tới nhà cung cấp AI.");
      const providerDetail =
        error instanceof ApiError &&
        error.details &&
        typeof error.details === "object" &&
        "providerDetail" in error.details &&
        typeof error.details.providerDetail === "string"
          ? error.details.providerDetail
          : null;
      setConnectionResult({
        status: "error",
        message: providerDetail
          ? `${baseMessage} Chi tiết từ provider: ${providerDetail}`
          : baseMessage,
      });
    }
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    if (!model.trim()) {
      toast.error("Vui lòng nhập tên model.");
      return;
    }
    if (kind === "openai_compatible" && !baseUrl.trim()) {
      toast.error("Vui lòng nhập URL endpoint.");
      return;
    }
    const input: SaveAiProviderInput = {
      displayName: displayName.trim() || undefined,
      kind,
      baseUrl: kind === "openai_compatible" ? baseUrl.trim() : null,
      model: model.trim(),
      apiKey: apiKey.trim() || undefined,
    };
    try {
      if (provider) {
        await updateMutation.mutateAsync({ id: provider.id, ...input });
      } else {
        await createMutation.mutateAsync(input);
      }
      toast.success(
        provider ? "Đã cập nhật provider." : "Đã thêm provider custom.",
        "Chọn provider trong danh sách để bắt đầu sử dụng."
      );
      onOpenChange(false);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể lưu cấu hình nhà cung cấp AI."));
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85dvh] max-w-xl flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>{provider ? "Sửa provider custom" : "Thêm provider custom"}</DialogTitle>
          <DialogDescription>
            Khai báo endpoint, model và API key. Provider mới được lưu vào danh sách nhưng chưa tự
            đổi provider đang dùng.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ai-provider-kind">Loại API</Label>
                <Select
                  value={kind}
                  items={KIND_OPTIONS}
                  onValueChange={(value) => {
                    if (value === "gemini" || value === "openai_compatible") setKind(value);
                  }}
                >
                  <SelectTrigger id="ai-provider-kind">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {KIND_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ai-provider-name">Tên hiển thị</Label>
                <Input
                  id="ai-provider-name"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  placeholder={kind === "gemini" ? "Gemini cá nhân" : "OpenRouter cá nhân"}
                  maxLength={80}
                />
              </div>
            </div>

            {kind === "openai_compatible" && (
              <div className="space-y-1.5">
                <Label htmlFor="ai-provider-base-url">Base URL</Label>
                <Input
                  id="ai-provider-base-url"
                  value={baseUrl}
                  onChange={(event) => setBaseUrl(event.target.value)}
                  placeholder="https://api.openai.com/v1"
                  autoComplete="off"
                  spellCheck={false}
                />
                <p className="text-xs text-muted-foreground">
                  Hệ thống gọi POST <span className="font-mono">/chat/completions</span>. Chỉ
                  hostname công khai được chấp nhận trừ khi máy chủ bật AI_ALLOW_PRIVATE_ENDPOINTS.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ai-provider-model">Model ID</Label>
                <Input
                  id="ai-provider-model"
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                  placeholder={kind === "gemini" ? "gemini-3.1-flash-lite" : "gpt-4o-mini"}
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={120}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ai-provider-key">API key</Label>
                <Input
                  id="ai-provider-key"
                  type="password"
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                  placeholder={
                    provider?.hasApiKey
                      ? `Đã lưu (${provider.apiKeyMask}) — để trống để giữ nguyên`
                      : kind === "gemini"
                        ? "Nhập API key"
                        : "Nhập API key nếu provider yêu cầu"
                  }
                  autoComplete="new-password"
                  spellCheck={false}
                  maxLength={500}
                />
              </div>
            </div>

            <Alert variant="muted" className="text-xs">
              API key được mã hóa trước khi lưu. Kiểm tra kết nối gửi một prompt mẫu với tồn kho và
              dị ứng giả lập, không gửi dữ liệu thật của gia đình.
            </Alert>
            {connectionResult && (
              <Alert
                variant={connectionResult.status === "success" ? "success" : "danger"}
                className="text-xs"
              >
                {connectionResult.message}
              </Alert>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={handleTest}>
              {testMutation.isPending ? (
                <RefreshCw className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              {testMutation.isPending ? "Đang kiểm tra..." : "Kiểm tra kết nối"}
            </Button>
            <Button type="submit" disabled={busy}>
              {createMutation.isPending || updateMutation.isPending
                ? "Đang lưu..."
                : "Lưu provider"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AiProviderSettings() {
  const query = useAiProviders();
  const selectMutation = useSelectAiProviderMutation();
  const deleteMutation = useDeleteAiProviderMutation();
  const [editorTarget, setEditorTarget] = useState<AiProviderView | null | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<AiProviderView | null>(null);

  async function selectProvider(providerId: string | null) {
    try {
      await selectMutation.mutateAsync(providerId);
      toast.success(
        providerId ? "Đã chọn provider custom." : "Đang dùng Gemini của ứng dụng.",
        "Lựa chọn này được dùng cho cả gia đình."
      );
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể đổi provider đang dùng."));
    }
  }

  async function deleteProvider() {
    if (!deleteTarget) return;
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
      toast.success("Đã xóa provider custom.");
      setDeleteTarget(null);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Không thể xóa provider custom."));
    }
  }

  if (query.isPending) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Nhà cung cấp AI</CardTitle>
          <CardDescription>Đang tải danh sách provider của gia đình...</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </CardContent>
      </Card>
    );
  }

  if (query.isError || !query.data) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Nhà cung cấp AI</CardTitle>
        </CardHeader>
        <CardContent>
          <Alert variant="danger" className="text-xs">
            {getApiErrorMessage(query.error, "Không thể tải danh sách provider.")}
          </Alert>
        </CardContent>
      </Card>
    );
  }

  const { providers, activeProviderId, systemDefault, canManage } = query.data;
  const activeCustomProvider =
    providers.find((provider) => provider.id === activeProviderId) ?? null;
  const editorOpen = editorTarget !== undefined;
  const activeLabel = activeCustomProvider
    ? `${activeCustomProvider.displayName} (${activeCustomProvider.model})`
    : `${systemDefault.displayName}${systemDefault.model ? ` (${systemDefault.model})` : ""}`;

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-ai-subtle text-ai">
              <ShieldCheck className="size-5" />
            </div>
            <div className="space-y-1.5">
              <CardTitle>Nhà cung cấp AI</CardTitle>
              <CardDescription>
                Gia đình dùng một provider tại một thời điểm. Owner có thể lưu nhiều provider custom
                và đổi provider đang dùng bất cứ lúc nào.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <Alert variant={systemDefault.available ? "info" : "muted"} className="text-xs">
            Gemini của ứng dụng là lựa chọn mặc định
            {systemDefault.available
              ? ` (${systemDefault.model}) và đang được ${activeProviderId ? "thay bằng provider custom đã chọn" : "chọn"}.`
              : "; máy chủ chưa có GEMINI_API_KEY, nên lựa chọn này sẽ dùng fallback công thức."}
          </Alert>
          {!canManage && (
            <p className="text-xs text-muted-foreground">
              Provider hiện dùng cho cả gia đình:{" "}
              <span className="font-medium text-foreground">{activeLabel}</span>. Dữ liệu tồn kho và
              dị ứng chỉ gửi tới provider này khi cần gọi AI.
            </p>
          )}
        </CardContent>
      </Card>

      {canManage ? (
        <>
          <Card className={activeProviderId === null ? "border-primary/50" : undefined}>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base">Gemini của ứng dụng</CardTitle>
                <CardDescription>
                  Provider mặc định do hệ thống cấu hình, dùng chung cho gia đình.
                </CardDescription>
              </div>
              {activeProviderId === null ? (
                <Badge variant="success">Đang chọn</Badge>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={selectMutation.isPending}
                  onClick={() => selectProvider(null)}
                >
                  Chọn Gemini
                </Button>
              )}
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {systemDefault.available
                ? `Model: ${systemDefault.model}`
                : "Máy chủ chưa cấu hình GEMINI_API_KEY; chọn Gemini sẽ chuyển sang công thức sẵn có."}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base">Provider custom</CardTitle>
                <CardDescription>
                  {providers.length === 0
                    ? "Chưa có provider custom nào được lưu."
                    : `${providers.length} provider custom đã lưu.`}
                </CardDescription>
              </div>
              <Button size="sm" onClick={() => setEditorTarget(null)}>
                <Plus className="size-4" />
                Thêm provider
              </Button>
            </CardHeader>
            {providers.length > 0 && (
              <CardContent className="space-y-3">
                {providers.map((provider) => {
                  const active = provider.id === activeProviderId;
                  return (
                    <div
                      key={provider.id}
                      className={`flex flex-col gap-3 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between ${active ? "border-primary/50 bg-secondary/40" : "border-border-subtle"}`}
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{provider.displayName}</span>
                          {active && <Badge variant="success">Đang chọn</Badge>}
                        </div>
                        <ProviderSummary provider={provider} />
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {!active && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={selectMutation.isPending}
                            onClick={() => selectProvider(provider.id)}
                          >
                            Chọn dùng
                          </Button>
                        )}
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Sửa ${provider.displayName}`}
                          onClick={() => setEditorTarget(provider)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          className="text-destructive hover:bg-destructive-subtle"
                          aria-label={`Xóa ${provider.displayName}`}
                          onClick={() => setDeleteTarget(provider)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            )}
          </Card>
        </>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Provider đang dùng</CardTitle>
          </CardHeader>
          <CardContent>
            {activeCustomProvider ? (
              <ProviderSummary provider={activeCustomProvider} />
            ) : (
              <p className="text-sm text-muted-foreground">{activeLabel}</p>
            )}
          </CardContent>
        </Card>
      )}

      <ProviderEditorDialog
        key={editorOpen ? (editorTarget?.id ?? "create") : "closed"}
        open={editorOpen}
        provider={editorTarget ?? null}
        onOpenChange={(open) => {
          if (!open) setEditorTarget(undefined);
        }}
      />

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa provider custom?</AlertDialogTitle>
            <AlertDialogDescription>
              Provider “{deleteTarget?.displayName}” sẽ bị xóa. Nếu đang được chọn, gia đình sẽ quay
              về Gemini của ứng dụng.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={deleteProvider} disabled={deleteMutation.isPending}>
              {deleteMutation.isPending ? "Đang xóa..." : "Xóa provider"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
