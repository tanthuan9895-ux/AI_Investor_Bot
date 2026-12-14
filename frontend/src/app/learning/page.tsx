"use client";

import { useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { cn } from "cn";
import { PageHeader } from "@/components/layout/page-header";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { LearningOverview } from "@/features/learning/components/learning-overview";
import { LearningRunTable } from "@/features/learning/components/learning-run-table";
import { PatternTable } from "@/features/learning/components/pattern-table";
import { InsightsTab } from "./insights-tab";
import { ProposalsTab } from "./proposals-tab";

function InsightsTabContent() {
  return <InsightsTab />;
}

function ProposalsTabContent() {
  return <ProposalsTab />;
}

export default function LearningPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="AI Learning Center"
        subtitle="Evidence-based strategy analysis"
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
          <div className="flex flex-col gap-4">
            <div className="flex justify-end">
              <Link
                href="/learning/reports"
                className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                Full page <ExternalLink className="size-3" />
              </Link>
            </div>
            <LearningRunTable />
          </div>
        </TabsContent>

        <TabsContent value="patterns">
          <div className="flex flex-col gap-4">
            <div className="flex justify-end">
              <Link
                href="/learning/patterns"
                className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                Full page <ExternalLink className="size-3" />
              </Link>
            </div>
            <PatternTable />
          </div>
        </TabsContent>

        <TabsContent value="insights">
          <div className="flex flex-col gap-4">
            <div className="flex justify-end">
              <Link
                href="/learning/insights"
                className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                Full page <ExternalLink className="size-3" />
              </Link>
            </div>
            <InsightsTabContent />
          </div>
        </TabsContent>

        <TabsContent value="proposals">
          <div className="flex flex-col gap-4">
            <div className="flex justify-end">
              <Link
                href="/learning/proposals"
                className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                Full page <ExternalLink className="size-3" />
              </Link>
            </div>
            <ProposalsTabContent />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
