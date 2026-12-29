import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
      <p className="font-heading text-6xl leading-none font-extrabold text-primary/30 tabular-nums">
        404
      </p>
      <h1 className="mt-4 font-heading text-2xl font-bold tracking-tight text-foreground">
        Không tìm thấy trang
      </h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
        Đường dẫn bạn truy cập không tồn tại hoặc đã được di chuyển.
      </p>
      <Link
        href="/dashboard"
        className="mt-6 inline-flex h-9.5 items-center justify-center rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-soft transition-colors hover:bg-primary-hover focus-visible:ring-3 focus-visible:ring-ring/35 focus-visible:outline-hidden"
      >
        Về trang tổng quan
      </Link>
    </main>
  );
}
