"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Alert,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/primitives";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[APP_ERROR_BOUNDARY]", error);
  }, [error]);

  return (
    <Card className="max-w-lg mx-auto mt-10">
      <CardHeader>
        <CardTitle>Đã xảy ra sự cố khi tải trang</CardTitle>
        <CardDescription>
          Hệ thống gặp trục trặc tạm thời. Bạn có thể thử tải lại trang này.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Alert variant="danger">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            {error.message || "Không thể hiển thị nội dung lúc này. Vui lòng thử lại."}
          </span>
        </Alert>
        <Button onClick={reset}>
          <RotateCcw className="h-4 w-4" />
          Thử tải lại
        </Button>
      </CardContent>
    </Card>
  );
}
