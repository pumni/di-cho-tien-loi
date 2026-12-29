"use client";

import * as React from "react";
import { Toast } from "@base-ui/react/toast";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastVariant = "success" | "error" | "warning" | "info";

export const toastManager = Toast.createToastManager();

function showToast(
  type: ToastVariant,
  title: string,
  description?: string,
  timeout = 4000
) {
  return toastManager.add({
    title,
    description,
    type,
    timeout,
    priority: type === "error" ? "high" : "low",
  });
}

export const toast = {
  success: (title: string, description?: string) =>
    showToast("success", title, description),
  error: (title: string, description?: string) =>
    showToast("error", title, description, 5500),
  warning: (title: string, description?: string) =>
    showToast("warning", title, description, 4500),
  info: (title: string, description?: string) =>
    showToast("info", title, description),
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
  error:
    "border-destructive/30 bg-card text-foreground [&_svg[data-toast-icon]]:text-destructive",
  warning: "border-warning/30 bg-card text-foreground [&_svg[data-toast-icon]]:text-warning",
  info: "border-ai/25 bg-card text-foreground [&_svg[data-toast-icon]]:text-ai",
};

function ToastList() {
  const { toasts } = Toast.useToastManager();

  return toasts.map((item) => {
    const type = (item.type as ToastVariant | undefined) ?? "info";
    const Icon = variantIcon[type] ?? Info;

    return (
      <Toast.Root
        key={item.id}
        toast={item}
        className={cn(
          "group pointer-events-auto relative flex w-full items-start gap-3 rounded-2xl border p-3.5 pr-9 shadow-elevated transition-all duration-200 outline-none select-none",
          "data-starting-style:translate-y-2 data-starting-style:opacity-0 data-ending-style:translate-x-4 data-ending-style:opacity-0 data-limited:opacity-0",
          variantStyles[type] ?? variantStyles.info
        )}
      >
        <Icon data-toast-icon className="h-4.5 w-4.5 shrink-0 mt-0.5" />
        <Toast.Content className="flex-1 min-w-0 space-y-0.5">
          {item.title && (
            <Toast.Title className="text-sm font-semibold leading-snug text-foreground">
              {item.title}
            </Toast.Title>
          )}
          {item.description && (
            <Toast.Description className="text-xs leading-relaxed text-muted-foreground">
              {item.description}
            </Toast.Description>
          )}
        </Toast.Content>
        <Toast.Close
          aria-label="Đóng thông báo"
          className="absolute right-2.5 top-2.5 inline-flex h-6 w-6 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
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
        <Toast.Viewport className="pointer-events-none fixed inset-x-4 top-4 z-50 mx-auto flex max-w-sm flex-col gap-2 sm:inset-x-auto sm:top-auto sm:right-5 sm:bottom-5 sm:w-full sm:max-w-[360px]">
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}
