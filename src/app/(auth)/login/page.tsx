"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Refrigerator,
  Sparkles,
} from "lucide-react";
import { BrandLogo, BrandMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import {
  Alert,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
} from "@/components/ui/primitives";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Đăng nhập thất bại.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Không thể kết nối máy chủ.");
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(demoEmail: string, demoPassword: string) {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError(null);
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-background">
      {/* Left Brand Showcase (Desktop) */}
      <aside className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-surface-sidebar border-r border-border p-10">
        <Link href="/" className="w-fit">
          <BrandLogo subtitle="Bếp thông minh & AI" />
        </Link>

        <div className="space-y-6 my-auto py-10">
          <h1 className="text-3xl font-extrabold tracking-tight text-foreground leading-tight">
            Chào mừng trở lại{" "}
            <span className="text-primary">gian bếp gia đình</span> của bạn
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Quản lý thực phẩm thông minh, nhắc hạn dùng kịp thời và biến những
            nguyên liệu còn trong tủ lạnh thành bữa cơm ngon mỗi ngày.
          </p>

          <ul className="space-y-3 text-sm text-foreground">
            <li className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-secondary text-primary shrink-0">
                <Refrigerator className="h-4 w-4" />
              </span>
              Theo dõi hạn dùng tủ lạnh theo ngăn lưu trữ
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-ai-subtle text-ai shrink-0">
                <Sparkles className="h-4 w-4" />
              </span>
              Gợi ý món ăn AI lọc dị ứng an toàn
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-warm-subtle text-warm shrink-0">
                <CheckCircle2 className="h-4 w-4" />
              </span>
              Đồng bộ danh sách đi chợ cùng gia đình
            </li>
          </ul>
        </div>

        <p className="relative z-10 text-xs text-muted-foreground">
          © 2026 Đi Chợ Tiện Lợi
        </p>
      </aside>

      {/* Right Form Panel */}
      <div className="lg:col-span-7 flex flex-col items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md space-y-6">
          <div className="flex flex-col items-center text-center gap-2 lg:hidden">
            <Link href="/">
              <BrandMark size="lg" />
            </Link>
            <p className="text-xs font-medium text-muted-foreground">
              Đi Chợ Tiện Lợi
            </p>
          </div>

          <Card className="shadow-elevated">
            <CardHeader className="space-y-1.5">
              <CardTitle className="text-2xl font-bold">Đăng nhập</CardTitle>
              <CardDescription>
                Nhập email và mật khẩu để truy cập không gian gia đình của bạn.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="login-email">Email</Label>
                  <Input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="demo@dichotienloi.local"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="login-password">Mật khẩu</Label>
                  <div className="relative">
                    <Input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="current-password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {error && <Alert variant="danger">{error}</Alert>}

                <Button type="submit" className="w-full" size="lg" disabled={loading}>
                  {loading ? "Đang đăng nhập..." : "Đăng nhập"}
                  {!loading && <ArrowRight className="h-4 w-4" />}
                </Button>
              </form>

              <div className="rounded-xl border border-border-subtle bg-surface-sunken/80 p-3.5 space-y-2">
                <p className="text-xs font-semibold text-foreground">
                  Tài khoản mẫu (chạm để điền nhanh):
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => fillDemo("demo@dichotienloi.local", "Demo@123")}
                    className="rounded-lg border border-border-subtle bg-card px-2.5 py-2 text-left text-xs transition-colors hover:border-primary/40 hover:bg-secondary/40 cursor-pointer"
                  >
                    <p className="font-semibold text-foreground">Chủ hộ (Demo)</p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      demo@dichotienloi.local
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => fillDemo("admin@dichotienloi.local", "Admin@123")}
                    className="rounded-lg border border-border-subtle bg-card px-2.5 py-2 text-left text-xs transition-colors hover:border-warm/40 hover:bg-warm-subtle/50 cursor-pointer"
                  >
                    <p className="font-semibold text-foreground">Quản trị viên</p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      admin@dichotienloi.local
                    </p>
                  </button>
                </div>
              </div>

              <p className="text-xs text-center text-muted-foreground">
                Chưa có tài khoản?{" "}
                <Link
                  href="/register"
                  className="text-primary font-semibold hover:underline"
                >
                  Đăng ký ngay
                </Link>
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
