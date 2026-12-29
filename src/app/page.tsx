import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock,
  Refrigerator,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Users,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandLogo } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { getSessionUser } from "@/lib/auth";

const features = [
  {
    icon: ShoppingCart,
    tone: "primary" as const,
    title: "Danh sách mua sắm gia đình",
    desc: "Phân loại theo danh mục, chia sẻ nhóm, tick đã mua và chuyển thẳng vào tủ lạnh chỉ với một chạm.",
  },
  {
    icon: Refrigerator,
    tone: "warm" as const,
    title: "Cảnh báo hạn dùng ≤ 3 ngày",
    desc: "Theo dõi tồn kho theo ngăn mát, ngăn đông, kệ khô cùng mẹo bảo quản và ghi nhận tiêu thụ/lãng phí.",
  },
  {
    icon: Sparkles,
    tone: "ai" as const,
    title: "Gợi ý món ăn AI an toàn",
    desc: "Ưu tiên đồ sắp hết hạn, lọc dị ứng cứng, đối chiếu kho thực tế & tự fallback khi lỗi mạng.",
  },
  {
    icon: CalendarDays,
    tone: "primary" as const,
    title: "Lên kế hoạch bữa ăn tuần",
    desc: "Sắp xếp thực đơn trực quan theo ngày/buổi và tự sinh danh sách mua cho nguyên liệu còn thiếu.",
  },
  {
    icon: Users,
    tone: "warm" as const,
    title: "Chia sẻ nhóm gia đình",
    desc: "Mời thành viên bằng mã mời, phân công người đi chợ và quản lý quyền chủ hộ / thành viên.",
  },
  {
    icon: BarChart3,
    tone: "ai" as const,
    title: "Báo cáo & giảm lãng phí",
    desc: "Thống kê mua sắm, xu hướng tiêu thụ và tỷ lệ thực phẩm lãng phí rõ ràng theo 7 hoặc 30 ngày.",
  },
];

const toneStyles = {
  primary: "bg-secondary text-secondary-foreground",
  warm: "bg-surface-sunken text-foreground",
  ai: "bg-surface-sunken text-foreground",
};

const steps = [
  {
    step: "01",
    title: "Lập danh sách & đi chợ",
    desc: "Cả nhà cùng thêm món cần mua, phân công người mua và tick hoàn thành ngay tại siêu thị.",
  },
  {
    step: "02",
    title: "Chuyển vào tủ lạnh",
    desc: "Đồ đã mua tự nhập kho với hạn dùng mặc định và nhắc nhở trước 3 ngày để không bị quên.",
  },
  {
    step: "03",
    title: "AI gợi ý & lên thực đơn",
    desc: "Nhận công thức phù hợp từ chính nguyên liệu sẵn có, trừ kho tự động sau khi nấu xong.",
  },
];

export default async function HomePage() {
  const user = await getSessionUser();
  if (user) {
    redirect("/dashboard");
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Sticky header */}
      <header className="sticky top-0 z-30 border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="min-w-0">
            <BrandLogo subtitle="Bếp thông minh & AI" />
          </Link>
          <div className="flex shrink-0 items-center gap-2">
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Đăng nhập
              </Button>
            </Link>
            <Link href="/register">
              <Button size="sm">
                Bắt đầu ngay
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="border-b border-border-subtle">
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 md:py-20 lg:grid-cols-12 lg:gap-12">
            <div className="space-y-6 text-center lg:col-span-7 lg:text-left">
              <Badge variant="default" className="mx-auto px-3 py-1 lg:mx-0">
                <Sparkles className="h-3.5 w-3.5" />
                Tích hợp Gemini AI + Rule-based Fallback
              </Badge>

              <h1 className="text-3xl leading-[1.15] font-extrabold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                Bếp gia đình gọn gàng, <span className="text-primary">đi chợ nhẹ nhàng</span> & bớt
                lãng phí mỗi ngày
              </h1>

              <p className="mx-auto max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg lg:mx-0">
                Chia sẻ danh sách mua sắm, theo dõi hạn sử dụng trước 3 ngày, lên thực đơn tuần và
                nhận gợi ý món ăn AI an toàn từ chính nguyên liệu có trong tủ lạnh nhà bạn.
              </p>

              <div className="flex flex-col items-center justify-center gap-3 pt-1 sm:flex-row lg:justify-start">
                <Link href="/register" className="w-full sm:w-auto">
                  <Button size="lg" className="w-full sm:w-auto">
                    Tạo tài khoản miễn phí
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/login" className="w-full sm:w-auto">
                  <Button variant="outline" size="lg" className="w-full sm:w-auto">
                    Dùng thử tài khoản demo
                  </Button>
                </Link>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pt-2 text-xs text-muted-foreground lg:justify-start">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  Lọc dị ứng cứng an toàn
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-warm" />
                  Nhắc hạn dùng trước 3 ngày
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-ai" />
                  Đối chiếu kho thực tế
                </span>
              </div>
            </div>

            {/* Interactive-feeling visual preview */}
            <div className="lg:col-span-5">
              <div className="relative mx-auto max-w-md space-y-3">
                {/* Preview Card 1: Shopping Progress */}
                <Card className="gap-3 p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary text-primary">
                        <ShoppingCart className="h-4.5 w-4.5" />
                      </span>
                      <div>
                        <p className="text-sm leading-tight font-semibold text-foreground">
                          Đi chợ cuối tuần
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Đang chia sẻ · 3 thành viên
                        </p>
                      </div>
                    </div>
                    <Badge variant="success" className="tabular-nums">
                      7/10 đã mua
                    </Badge>
                  </div>
                  <Progress
                    value={70}
                    size="sm"
                    variant="success"
                    aria-label="Tiến độ mua sắm mẫu"
                  />
                </Card>

                {/* Preview Card 2: Fridge Alerts */}
                <Card className="gap-2.5 p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                      Ưu tiên dùng sớm
                    </p>
                    <Badge variant="warning">2 sắp hết hạn</Badge>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between rounded-xl border border-warning/20 bg-warning-subtle/70 px-3 py-2">
                      <div>
                        <p className="text-sm font-medium text-foreground">Cải bó xôi hữu cơ</p>
                        <p className="text-[11px] text-muted-foreground">300 g · Ngăn mát</p>
                      </div>
                      <Badge variant="warning">Còn 1 ngày</Badge>
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-surface-sunken px-3 py-2">
                      <div>
                        <p className="text-sm font-medium text-foreground">Ức gà phi lê</p>
                        <p className="text-[11px] text-muted-foreground">500 g · Ngăn mát</p>
                      </div>
                      <Badge variant="cooler">Còn 2 ngày</Badge>
                    </div>
                  </div>
                </Card>

                {/* Preview Card 3: AI Suggestion */}
                <Card className="gap-2 p-4">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                      <Sparkles className="h-3.5 w-3.5" />
                      Gợi ý Gemini AI hôm nay
                    </span>
                    <span className="text-[11px] text-muted-foreground">25 phút</span>
                  </div>
                  <p className="text-sm font-bold text-foreground">Canh cải bó xôi thịt gà băm</p>
                  <p className="text-xs text-muted-foreground">
                    Tận dụng 2 nguyên liệu sắp hết hạn · Đủ đồ trong tủ lạnh
                  </p>
                </Card>
              </div>
            </div>
          </div>
        </section>

        {/* Workflow 3 steps */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 md:py-16">
          <div className="mx-auto mb-10 max-w-2xl space-y-2 text-center">
            <p className="text-xs font-semibold tracking-[0.1em] text-primary uppercase">
              Quy trình khép kín
            </p>
            <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Ba bước đơn giản cho mỗi tuần ăn ngon
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {steps.map((item) => (
              <Card key={item.step} variant="sunken" className="gap-3 p-6">
                <span className="font-heading text-3xl leading-none font-extrabold text-primary/30 tabular-nums">
                  {item.step}
                </span>
                <h3 className="text-base font-bold text-foreground">{item.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* Features Grid */}
        <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
          <div className="mx-auto mb-10 max-w-2xl space-y-2 text-center">
            <p className="text-xs font-semibold tracking-[0.1em] text-warm uppercase">
              Tính năng nổi bật
            </p>
            <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Mọi thứ gia đình cần trong một ứng dụng
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <Card key={f.title} className="transition-shadow hover:shadow-elevated">
                  <CardContent className="space-y-3 p-6">
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-2xl ${toneStyles[f.tone]}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-base font-bold text-card-foreground">{f.title}</h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border-subtle bg-surface-sidebar">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row sm:px-6">
          <BrandLogo size="sm" subtitle="Quản lý bếp & thực phẩm gia đình" />
          <p className="text-center text-xs text-muted-foreground sm:text-right">
            © 2026 Đi Chợ Tiện Lợi · Thiết kế hướng tới bữa ăn tươi ngon và ít lãng phí.
          </p>
        </div>
      </footer>
    </div>
  );
}
