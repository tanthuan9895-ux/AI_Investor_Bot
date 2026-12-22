"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { PageHeader } from "@/components/layout/page-header";
import { ClosedTradesTable } from "@/features/portfolio/components/closed-trades-table";

export default function TradesPage() {
  return (
    <>
      <PageHeader
        title="Lịch sử lệnh"
        subtitle="Mọi lệnh giả lập (PAPER) đã đóng · lời/lỗ đã trừ phí"
        actions={
          <Link href="/portfolio" className="fx-select">
            Vị thế đang mở <ArrowRight size={12} strokeWidth={ICON_STROKE} />
          </Link>
        }
      />
      <ClosedTradesTable limit={200} />
    </>
  );
}
