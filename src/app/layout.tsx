import type { Metadata } from "next";
import { Be_Vietnam_Pro, Inter } from "next/font/google";
import { AppToaster } from "@/components/ui/toast";
import "./globals.css";

const inter = Inter({
  subsets: ["latin", "vietnamese"],
  variable: "--font-inter",
  display: "swap",
});

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-be-vietnam-pro",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Đi Chợ Tiện Lợi — Quản lý tủ lạnh, thực đơn & gợi ý món ăn AI",
    template: "%s · Đi Chợ Tiện Lợi",
  },
  description:
    "Hệ thống lập danh sách mua sắm gia đình, quản lý hạn dùng tủ lạnh, lên kế hoạch bữa ăn và gợi ý món ăn thông minh bằng Gemini AI.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className={`${inter.variable} ${beVietnamPro.variable}`}>
      <body className="min-h-screen antialiased bg-background text-foreground">
        <AppToaster>{children}</AppToaster>
      </body>
    </html>
  );
}
