import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin", "vietnamese"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Đi Chợ Tiện Lợi — Quản lý tủ lạnh, thực đơn & gợi ý món ăn AI",
  description:
    "Hệ thống lập danh sách mua sắm gia đình, quản lý hạn dùng tủ lạnh, lên kế hoạch bữa ăn và gợi ý món ăn thông minh bằng Gemini AI.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className={inter.variable}>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
