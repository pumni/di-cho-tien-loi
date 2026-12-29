"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Eye,
  EyeOff,
  ShoppingCart,
  Users,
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

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [householdName, setHouseholdName] = useState("");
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
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          householdName: householdName || undefined,
          email,
          password,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Đăng ký thất bại.");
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

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-background">
      {/* Left Brand Showcase (Desktop) */}
      <aside className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-surface-sidebar border-r border-border p-10">
        <Link href="/" className="w-fit">
          <BrandLogo subtitle="Bếp thông minh & AI" />
        </Link>

        <div className="space-y-6 my-auto py-10">
          <h1 className="text-3xl font-extrabold tracking-tight text-foreground leading-tight">
            Khởi tạo <span className="text-primary">nhóm gia đình</span> chỉ
            trong 30 giây
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Sau khi đăng ký, bạn sẽ tự động có nhóm gia đình riêng để quản lý
            tủ lạnh, mời người thân và lên kế hoạch bữa ăn hằng tuần.
          </p>

          <ul className="space-y-3 text-sm text-foreground">
            <li className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-secondary text-primary shrink-0">
                <Users className="h-4 w-4" />
              </span>
              Mời người thân bằng mã mời bảo mật
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-warm-subtle text-warm shrink-0">
                <ShoppingCart className="h-4 w-4" />
              </span>
              Chuyển thẳng đồ đã mua vào tủ lạnh
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-ai-subtle text-ai shrink-0">
                <CalendarDays className="h-4 w-4" />
              </span>
              Tự sinh danh sách mua từ thực đơn tuần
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
              <CardTitle className="text-2xl font-bold">Tạo tài khoản</CardTitle>
              <CardDescription>
                Hệ thống sẽ tự khởi tạo nhóm gia đình đầu tiên cho bạn.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="reg-fullname">Họ và tên</Label>
                  <Input
                    id="reg-fullname"
                    required
                    autoComplete="name"
                    placeholder="Nguyễn Minh Anh"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="reg-household">
                    Tên nhóm gia đình{" "}
                    <span className="text-muted-foreground font-normal">
                      (tùy chọn)
                    </span>
                  </Label>
                  <Input
                    id="reg-household"
                    placeholder="Gia đình Minh Anh"
                    value={householdName}
                    onChange={(e) => setHouseholdName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="reg-email">Email</Label>
                  <Input
                    id="reg-email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="reg-password">Mật khẩu (≥ 8 ký tự)</Label>
                  <div className="relative">
                    <Input
                      id="reg-password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={8}
                      autoComplete="new-password"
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
                  {loading ? "Đang tạo tài khoản..." : "Đăng ký miễn phí"}
                  {!loading && <ArrowRight className="h-4 w-4" />}
                </Button>
              </form>

              <p className="text-xs text-center text-muted-foreground">
                Đã có tài khoản?{" "}
                <Link
                  href="/login"
                  className="text-primary font-semibold hover:underline"
                >
                  Đăng nhập
                </Link>
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
