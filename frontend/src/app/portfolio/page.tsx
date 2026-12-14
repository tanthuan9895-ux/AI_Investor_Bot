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
    <div className="flex flex-col gap-3">
      <PageHeader
        title="Paper Portfolio"
        subtitle="Simulated Trading Account"
      />

      <PortfolioSummary />

      <Tabs defaultValue="open">
        <TabsList className="h-8">
          <TabsTrigger value="open" className="text-caption px-3 py-1">
            Open Positions
          </TabsTrigger>
          <TabsTrigger value="closed" className="text-caption px-3 py-1">
            Closed Trades
          </TabsTrigger>
          <TabsTrigger value="analytics" className="text-caption px-3 py-1">
            Analytics
          </TabsTrigger>
        </TabsList>

        <TabsContent value="open" className="mt-3">
          <OpenPositionsTable />
        </TabsContent>

        <TabsContent value="closed" className="mt-3">
          <ClosedTradesTable />
        </TabsContent>

        <TabsContent value="analytics" className="mt-3">
          <div className="grid gap-3 lg:grid-cols-2">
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
