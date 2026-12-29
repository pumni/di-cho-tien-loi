import Link from "next/link";
import { redirect } from "next/navigation";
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
import { getSessionUser } from "@/lib/auth";
import { BrandLogo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, Progress } from "@/components/ui/primitives";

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
    <div className="min-h-screen bg-background flex flex-col">
      {/* Sticky header */}
      <header className="border-b border-border bg-card sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link href="/" className="min-w-0">
            <BrandLogo subtitle="Bếp thông minh & AI" />
          </Link>
          <div className="flex items-center gap-2 shrink-0">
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
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 md:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
              <Badge variant="default" className="px-3 py-1 mx-auto lg:mx-0">
                <Sparkles className="h-3.5 w-3.5" />
                Tích hợp Gemini AI + Rule-based Fallback
              </Badge>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-foreground leading-[1.15]">
                Bếp gia đình gọn gàng,{" "}
                <span className="text-primary">đi chợ nhẹ nhàng</span> & bớt lãng
                phí mỗi ngày
              </h1>

              <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-2xl mx-auto lg:mx-0">
                Chia sẻ danh sách mua sắm, theo dõi hạn sử dụng trước 3 ngày,
                lên thực đơn tuần và nhận gợi ý món ăn AI an toàn từ chính
                nguyên liệu có trong tủ lạnh nhà bạn.
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 pt-1">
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

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 pt-2 text-xs text-muted-foreground">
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
                <Card className="p-4 gap-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary text-primary">
                        <ShoppingCart className="h-4.5 w-4.5" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-foreground leading-tight">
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
                  <Progress value={70} size="sm" variant="success" aria-label="Tiến độ mua sắm mẫu" />
                </Card>

                {/* Preview Card 2: Fridge Alerts */}
                <Card className="p-4 gap-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Ưu tiên dùng sớm
                    </p>
                    <Badge variant="warning">2 sắp hết hạn</Badge>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between rounded-xl bg-warning-subtle/70 border border-warning/20 px-3 py-2">
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          Cải bó xôi hữu cơ
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          300 g · Ngăn mát
                        </p>
                      </div>
                      <Badge variant="warning">Còn 1 ngày</Badge>
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-surface-sunken px-3 py-2">
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          Ức gà phi lê
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          500 g · Ngăn mát
                        </p>
                      </div>
                      <Badge variant="cooler">Còn 2 ngày</Badge>
                    </div>
                  </div>
                </Card>

                {/* Preview Card 3: AI Suggestion */}
                <Card className="p-4 gap-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                      <Sparkles className="h-3.5 w-3.5" />
                      Gợi ý Gemini AI hôm nay
                    </span>
                    <span className="text-[11px] text-muted-foreground">25 phút</span>
                  </div>
                  <p className="text-sm font-bold text-foreground">
                    Canh cải bó xôi thịt gà băm
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Tận dụng 2 nguyên liệu sắp hết hạn · Đủ đồ trong tủ lạnh
                  </p>
                </Card>
              </div>
            </div>
          </div>
        </section>

        {/* Workflow 3 steps */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-14 md:py-16">
          <div className="text-center max-w-2xl mx-auto space-y-2 mb-10">
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-primary">
              Quy trình khép kín
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Ba bước đơn giản cho mỗi tuần ăn ngon
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {steps.map((item) => (
              <Card key={item.step} variant="sunken" className="p-6 gap-3">
                <span
                  className="text-3xl font-extrabold text-primary/30 tabular-nums leading-none"
                  style={{ fontFamily: "var(--font-heading)" }}
                >
                  {item.step}
                </span>
                <h3 className="text-base font-bold text-foreground">
                  {item.title}
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {item.desc}
                </p>
              </Card>
            ))}
          </div>
        </section>

        {/* Features Grid */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-16">
          <div className="text-center max-w-2xl mx-auto space-y-2 mb-10">
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-warm">
              Tính năng nổi bật
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Mọi thứ gia đình cần trong một ứng dụng
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <Card key={f.title} className="hover:shadow-elevated transition-shadow">
                  <CardContent className="p-6 space-y-3">
                    <div
                      className={`h-11 w-11 rounded-2xl flex items-center justify-center ${toneStyles[f.tone]}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="font-bold text-base text-card-foreground">
                      {f.title}
                    </h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {f.desc}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border-subtle bg-surface-sidebar">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <BrandLogo size="sm" subtitle="Quản lý bếp & thực phẩm gia đình" />
          <p className="text-xs text-muted-foreground text-center sm:text-right">
            © 2026 Đi Chợ Tiện Lợi · Thiết kế hướng tới bữa ăn tươi ngon và ít lãng phí.
          </p>
        </div>
      </footer>
    </div>
  );
}
