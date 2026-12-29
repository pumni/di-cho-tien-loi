"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[GLOBAL_ERROR_BOUNDARY]", error);
  }, [error]);

  return (
    <html lang="vi">
      <body className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center text-foreground antialiased">
        <h1 className="font-heading text-2xl font-bold tracking-tight">
          Đã xảy ra lỗi nghiêm trọng
        </h1>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
          {error.message || "Ứng dụng gặp sự cố ngoài dự kiến. Vui lòng thử tải lại."}
        </p>
        <Button className="mt-6" onClick={reset}>
          Thử tải lại
        </Button>
      </body>
    </html>
  );
}
