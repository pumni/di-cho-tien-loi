"use client";

import { Toast } from "@base-ui/react/toast";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import type * as React from "react";
import { cn } from "@/lib/utils";

export type ToastVariant = "success" | "error" | "warning" | "info";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastExtraData {
  action?: ToastAction;
}

export const toastManager = Toast.createToastManager();

function showToast(
  type: ToastVariant,
  title: string,
  description?: string,
  timeout = 4000,
  action?: ToastAction
) {
  return toastManager.add({
    title,
    description,
    type,
    timeout: action ? Math.max(timeout, 6000) : timeout,
    priority: type === "error" ? "high" : "low",
    data: action ? ({ action } satisfies ToastExtraData) : undefined,
  });
}

export const toast = {
  success: (title: string, description?: string, action?: ToastAction) =>
    showToast("success", title, description, 4000, action),
  error: (title: string, description?: string, action?: ToastAction) =>
    showToast("error", title, description, 5500, action),
  warning: (title: string, description?: string, action?: ToastAction) =>
    showToast("warning", title, description, 4500, action),
  info: (title: string, description?: string, action?: ToastAction) =>
    showToast("info", title, description, 4000, action),
  dismiss: (id?: string) => toastManager.close(id),
};

const variantIcon: Record<ToastVariant, React.ComponentType<{ className?: string }>> = {
  success: CheckCircle2,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
};

const variantStyles: Record<ToastVariant, string> = {
  success: "border-success/25 bg-card text-foreground [&_svg[data-toast-icon]]:text-success",
  error: "border-destructive/30 bg-card text-foreground [&_svg[data-toast-icon]]:text-destructive",
  warning: "border-warning/30 bg-card text-foreground [&_svg[data-toast-icon]]:text-warning",
  info: "border-ai/25 bg-card text-foreground [&_svg[data-toast-icon]]:text-ai",
};

function ToastList() {
  const { toasts } = Toast.useToastManager();

  return toasts.map((item) => {
    const type = (item.type as ToastVariant | undefined) ?? "info";
    const Icon = variantIcon[type] ?? Info;
    const action = (item.data as ToastExtraData | undefined)?.action;

    return (
      <Toast.Root
        key={item.id}
        data-slot="toast"
        toast={item}
        className={cn(
          "group pointer-events-auto relative flex w-full items-start gap-3 rounded-2xl border p-3.5 pr-9 shadow-elevated outline-hidden transition-all duration-200 select-none",
          "data-ending-style:translate-x-4 data-ending-style:opacity-0 data-limited:opacity-0 data-starting-style:translate-y-2 data-starting-style:opacity-0",
          variantStyles[type] ?? variantStyles.info
        )}
      >
        <Icon data-toast-icon className="mt-0.5 size-4.5 shrink-0" />
        <Toast.Content data-slot="toast-content" className="min-w-0 flex-1 space-y-1">
          {item.title && (
            <Toast.Title
              data-slot="toast-title"
              className="text-sm leading-snug font-semibold text-foreground"
            >
              {item.title}
            </Toast.Title>
          )}
          {item.description && (
            <Toast.Description
              data-slot="toast-description"
              className="text-xs leading-relaxed text-muted-foreground"
            >
              {item.description}
            </Toast.Description>
          )}
          {action && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => {
                  action.onClick();
                  toastManager.close(item.id);
                }}
                className="cursor-pointer rounded-lg bg-secondary px-2.5 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary/15"
              >
                {action.label}
              </button>
            </div>
          )}
        </Toast.Content>
        <Toast.Close
          data-slot="toast-close"
          aria-label="Đóng thông báo"
          className="absolute top-2.5 right-2.5 inline-flex size-6 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-3.5" />
        </Toast.Close>
      </Toast.Root>
    );
  });
}

export function AppToaster({ children }: { children: React.ReactNode }) {
  return (
    <Toast.Provider toastManager={toastManager} timeout={4000} limit={4}>
      {children}
      <Toast.Portal>
        <Toast.Viewport
          data-slot="toast-viewport"
          className="pointer-events-none fixed inset-x-4 top-4 z-50 mx-auto flex max-w-sm flex-col gap-2 sm:inset-x-auto sm:top-auto sm:right-5 sm:bottom-5 sm:w-full sm:max-w-[360px]"
        >
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}
