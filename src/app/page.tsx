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
import { InteractivePreview } from "@/components/landing/interactive-preview";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Button } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth";

const features = [
  {
    icon: ShoppingCart,
    title: "Danh sách mua sắm gia đình",
    desc: "Phân loại theo danh mục, đồng bộ nhóm trực tiếp, tick đã mua và chuyển thẳng vào tủ lạnh chỉ một chạm.",
  },
  {
    icon: Refrigerator,
    title: "Cảnh báo hạn dùng ≤ 3 ngày",
    desc: "Theo dõi tồn kho theo ngăn mát, ngăn đông, kệ khô kèm mẹo bảo quản và ghi nhận tiêu thụ/lãng phí.",
  },
  {
    icon: Sparkles,
    title: "Gợi ý món ăn AI an toàn",
    desc: "Ưu tiên đồ sắp hết hạn, lọc dị ứng cứng, đối chiếu kho thực tế & tự fallback khi lỗi mạng.",
  },
  {
    icon: CalendarDays,
    title: "Lên kế hoạch bữa ăn tuần",
    desc: "Sắp xếp thực đơn trực quan theo tuần/ngày và tự sinh danh sách mua cho nguyên liệu còn thiếu.",
  },
  {
    icon: Users,
    title: "Chia sẻ nhóm gia đình",
    desc: "Mời thành viên bằng mã mời, phân công người đi chợ và quản lý quyền chủ hộ / thành viên.",
  },
  {
    icon: BarChart3,
    title: "Báo cáo & giảm lãng phí",
    desc: "Thống kê mua sắm, xu hướng tiêu thụ và tỷ lệ thực phẩm lãng phí rõ ràng theo 7 hoặc 30 ngày.",
  },
];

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
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-sm">
        <div className="mx-auto flex h-15 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="min-w-0">
            <BrandLogo subtitle="Bếp thông minh & AI" />
          </Link>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Đăng nhập
              </Button>
            </Link>
            <Link href="/register">
              <Button size="sm">
                Bắt đầu ngay
                <ArrowRight className="size-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Editorial Hero Section */}
        <section className="border-b border-border-subtle">
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 md:py-20 lg:grid-cols-12 lg:gap-12">
            <div className="space-y-6 text-center lg:col-span-6 lg:text-left">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
                <Sparkles className="size-3.5" />
                Tích hợp Gemini AI + Rule-based Fallback
              </p>

              <h1 className="text-3xl leading-[1.12] font-extrabold tracking-tight text-foreground sm:text-4xl lg:text-[46px]">
                Bếp gia đình gọn gàng, <span className="text-primary">đi chợ nhẹ nhàng</span> &amp;
                bớt lãng phí mỗi ngày
              </h1>

              <p className="mx-auto max-w-xl text-base leading-relaxed text-muted-foreground lg:mx-0">
                Chia sẻ danh sách mua sắm, theo dõi hạn sử dụng trước 3 ngày, lên thực đơn tuần và
                nhận gợi ý món ăn AI an toàn từ chính nguyên liệu có trong tủ lạnh nhà bạn.
              </p>

              <div className="flex flex-col items-center justify-center gap-3 pt-1 sm:flex-row lg:justify-start">
                <Link href="/register" className="w-full sm:w-auto">
                  <Button size="lg" className="w-full sm:w-auto">
                    Tạo tài khoản miễn phí
                    <ArrowRight className="size-4" />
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
                  <ShieldCheck className="size-4 text-primary" />
                  Lọc dị ứng cứng an toàn
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="size-4 text-warm" />
                  Nhắc hạn dùng ≤ 3 ngày
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="size-4 text-ai" />
                  Đối chiếu kho thực tế
                </span>
              </div>
            </div>

            {/* Live interactive demo widget */}
            <div className="lg:col-span-6">
              <InteractivePreview />
            </div>
          </div>
        </section>

        {/* Workflow 3 steps — clean open editorial strip */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 md:py-16">
          <div className="mb-10 max-w-xl space-y-2">
            <p className="text-xs font-medium text-primary">Quy trình khép kín</p>
            <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Ba bước đơn giản cho mỗi tuần ăn ngon
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-8 border-t border-border-subtle pt-8 md:grid-cols-3">
            {steps.map((item) => (
              <div key={item.step} className="space-y-2.5">
                <span className="font-heading text-2xl leading-none font-bold text-primary/60 tabular-nums">
                  {item.step}
                </span>
                <h3 className="text-base font-bold text-foreground">{item.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Features — quiet hairline grid */}
        <section className="border-t border-border-subtle bg-surface-sidebar/50">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 md:py-16">
            <div className="mb-10 max-w-xl space-y-2">
              <p className="text-xs font-medium text-warm">Tính năng cốt lõi</p>
              <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Mọi thứ gia đình cần trong một không gian gọn nhẹ
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((f) => {
                const Icon = f.icon;
                return (
                  <div key={f.title} className="space-y-2.5">
                    <div className="flex size-10 items-center justify-center rounded-xl border border-border-subtle bg-card text-primary shadow-soft">
                      <Icon className="size-4.5" />
                    </div>
                    <h3 className="text-base font-bold text-foreground">{f.title}</h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border-subtle bg-card">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-7 sm:flex-row sm:px-6">
          <BrandLogo size="sm" subtitle="Quản lý bếp & thực phẩm gia đình" />
          <p className="text-center text-xs text-muted-foreground sm:text-right">
            © 2026 Đi Chợ Tiện Lợi · Thiết kế hướng tới bữa ăn tươi ngon và ít lãng phí.
          </p>
        </div>
      </footer>
    </div>
  );
}
