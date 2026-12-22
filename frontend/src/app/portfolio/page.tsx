"use client";

import { PageHeader } from "@/components/layout/page-header";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { PortfolioSummary } from "@/features/portfolio/components/portfolio-summary";
import { OpenPositionsTable } from "@/features/portfolio/components/open-positions-table";
import { ClosedTradesTable } from "@/features/portfolio/components/closed-trades-table";
import { EquityChart } from "@/features/portfolio/components/equity-chart";
import { PerformanceBreakdown } from "@/features/portfolio/components/performance-breakdown";

export default function PortfolioPage() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Vị thế đang mở"
        subtitle="Tài khoản giả lập (tiền ảo)"
      />

      <PortfolioSummary />

      <Tabs defaultValue="open">
        <TabsList className="h-9 bg-[var(--glass-bg)] border border-[var(--glass-border)] rounded-lg">
          <TabsTrigger value="open" className="text-[13px] px-3 py-1.5">
            Open Positions
          </TabsTrigger>
          <TabsTrigger value="closed" className="text-[13px] px-3 py-1.5">
            Closed Trades
          </TabsTrigger>
          <TabsTrigger value="analytics" className="text-[13px] px-3 py-1.5">
            Analytics
          </TabsTrigger>
        </TabsList>

        <TabsContent value="open" className="mt-5">
          <OpenPositionsTable />
        </TabsContent>

        <TabsContent value="closed" className="mt-5">
          <ClosedTradesTable />
        </TabsContent>

        <TabsContent value="analytics" className="mt-5">
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="lg:col-span-2">
              <EquityChart />
            </div>
            <PerformanceBreakdown />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
