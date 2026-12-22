"use client";

import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { LearningOverview } from "@/features/learning/components/learning-overview";
import { LearningRunTable } from "@/features/learning/components/learning-run-table";
import { PatternTable } from "@/features/learning/components/pattern-table";
import { InsightsTab } from "./insights-tab";
import { ProposalsTab } from "./proposals-tab";

function FullPageLink({ href }: { href: string }) {
  return (
    <div className="flex justify-end">
      <Link
        href={href}
        className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
      >
        Full page <ExternalLink className="size-2.5" />
      </Link>
    </div>
  );
}

export default function LearningPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Tổng quan học máy"
        subtitle="Phân tích chiến lược dựa trên bằng chứng"
      />

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="reports">Reports</TabsTrigger>
          <TabsTrigger value="patterns">Patterns</TabsTrigger>
          <TabsTrigger value="insights">Insights</TabsTrigger>
          <TabsTrigger value="proposals">Proposals</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <LearningOverview />
        </TabsContent>

        <TabsContent value="reports">
          <div className="flex flex-col gap-6">
            <FullPageLink href="/learning/reports" />
            <LearningRunTable />
          </div>
        </TabsContent>

        <TabsContent value="patterns">
          <div className="flex flex-col gap-6">
            <FullPageLink href="/learning/patterns" />
            <PatternTable />
          </div>
        </TabsContent>

        <TabsContent value="insights">
          <div className="flex flex-col gap-6">
            <FullPageLink href="/learning/insights" />
            <InsightsTab />
          </div>
        </TabsContent>

        <TabsContent value="proposals">
          <div className="flex flex-col gap-6">
            <FullPageLink href="/learning/proposals" />
            <ProposalsTab />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
