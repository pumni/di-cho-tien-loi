import type { Metadata } from "next";
import { Be_Vietnam_Pro, Inter } from "next/font/google";
import { AppToaster } from "@/components/ui/toast";
import { Providers } from "./providers";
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

const themeInitScript = `
(function() {
  try {
    var mode = localStorage.getItem('theme') || 'system';
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var isDark = mode === 'dark' || (mode === 'system' && prefersDark);
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="vi"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${inter.variable} ${beVietnamPro.variable}`}
    >
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: Anti-FOUC theme init script tĩnh không nhận input người dùng */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen bg-background text-foreground antialiased">
        <Providers>
          <AppToaster>{children}</AppToaster>
        </Providers>
      </body>
    </html>
  );
}
