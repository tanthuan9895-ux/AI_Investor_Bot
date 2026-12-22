import Link from "next/link";
import { ArrowRight } from "lucide-react";

export default function NotFound() {
  return (
    <section className="fx-card mx-auto mt-10 flex max-w-md flex-col items-center gap-3 text-center" aria-label="Không tìm thấy trang">
      <h1 className="fx-title" style={{ fontSize: 52 }}>404</h1>
      <p className="text-[14px] fx-muted-2">Không tìm thấy trang này. Có thể địa chỉ đã đổi hoặc gõ sai.</p>
      <Link href="/" className="fx-select mt-2">Về trang Tổng quan <ArrowRight size={12} strokeWidth={1.75} /></Link>
    </section>
  );
}
