import Link from "next/link";
import { redirect } from "next/navigation";
import {
  CalendarDays,
  Refrigerator,
  ShoppingCart,
  Sparkles,
  BarChart3,
  Users,
} from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { Button } from "@/components/ui/button";

export default async function HomePage() {
  const user = await getSessionUser();
  if (user) {
    redirect("/dashboard");
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="border-b border-border bg-white">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-white">
              <ShoppingCart className="h-5 w-5" />
            </div>
            <span className="font-bold text-base">Đi Chợ Tiện Lợi</span>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Đăng nhập
              </Button>
            </Link>
            <Link href="/register">
              <Button size="sm">Bắt đầu ngay</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto px-4 py-14 md:py-20">
        <div className="text-center max-w-3xl mx-auto space-y-5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
            <Sparkles className="h-3.5 w-3.5" />
            Tích hợp Gemini AI + Rule-based Fallback
          </span>
          <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-foreground">
            Quản lý đi chợ, tủ lạnh & thực đơn thông minh cho gia đình
          </h1>
          <p className="text-base md:text-lg text-muted-foreground">
            Lập danh sách mua sắm chia sẻ, theo dõi hạn sử dụng trước 3 ngày,
            gợi ý món ăn AI từ nguyên liệu sẵn có và giảm thiểu lãng phí thực phẩm.
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <Link href="/register">
              <Button size="lg">Tạo tài khoản miễn phí</Button>
            </Link>
            <Link href="/login">
              <Button variant="outline" size="lg">
                Đăng nhập tài khoản demo
              </Button>
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-14">
          {[
            {
              icon: ShoppingCart,
              title: "Danh sách mua sắm gia đình",
              desc: "Phân loại theo danh mục, chia sẻ nhóm, tick đã mua và chuyển thẳng vào tủ lạnh.",
            },
            {
              icon: Refrigerator,
              title: "Cảnh báo hạn dùng ≤ 3 ngày",
              desc: "Theo dõi tồn kho, vị trí lưu trữ, gợi ý bảo quản và ghi nhận tiêu thụ/lãng phí.",
            },
            {
              icon: Sparkles,
              title: "Gợi ý món ăn AI an toàn",
              desc: "Ưu tiên đồ sắp hết hạn, lọc dị ứng cứng, đối chiếu kho thực tế & tự fallback khi lỗi.",
            },
            {
              icon: CalendarDays,
              title: "Lên kế hoạch bữa ăn tuần",
              desc: "Sắp xếp thực đơn ngày/tuần và tự sinh danh sách mua cho nguyên liệu còn thiếu.",
            },
            {
              icon: Users,
              title: "Chia sẻ nhóm gia đình",
              desc: "Mời thành viên bằng mã mời, phân quyền chủ hộ / thành viên / quản trị viên.",
            },
            {
              icon: BarChart3,
              title: "Báo cáo & giảm lãng phí",
              desc: "Thống kê mua sắm, xu hướng tiêu thụ và tỷ lệ thực phẩm lãng phí theo thời gian.",
            },
          ].map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="rounded-xl border border-border bg-white p-5 space-y-2 shadow-xs"
              >
                <div className="h-9 w-9 rounded-lg bg-secondary text-secondary-foreground flex items-center justify-center">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="font-semibold text-sm">{f.title}</h2>
                <p className="text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
