"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { PageHeader } from "@/components/layout/page-header";
import { PortfolioSummary } from "@/features/portfolio/components/portfolio-summary";
import { OpenPositionsTable } from "@/features/portfolio/components/open-positions-table";
import { EquityChart } from "@/features/portfolio/components/equity-chart";
import { PerformanceBreakdown } from "@/features/portfolio/components/performance-breakdown";

export default function PortfolioPage() {
  return (
    <>
      <PageHeader
        title="Vị thế đang mở"
        subtitle="Tài khoản giả lập (PAPER) · tiền ảo, không dùng tiền thật"
        actions={
          <Link href="/trades" className="fx-select">
            Lịch sử lệnh <ArrowRight size={12} strokeWidth={ICON_STROKE} />
          </Link>
        }
      />
      <PortfolioSummary />
      <OpenPositionsTable />
      <div className="fx-grid-bottom">
        <EquityChart />
        <PerformanceBreakdown />
      </div>
    </>
  );
}
