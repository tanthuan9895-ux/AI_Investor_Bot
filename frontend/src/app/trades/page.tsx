"use client";

import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ClosedTradesTable } from "@/features/portfolio/components/closed-trades-table";

type DirectionFilter = "" | "LONG" | "SHORT";

export default function TradesPage() {
  const [symbolFilter, setSymbolFilter] = useState("");
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>("");

  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        title="Trade History"
        subtitle="All Paper Trades"
      />

      {/* Inline filter bar */}
      <div className="flex items-center gap-2 rounded border border-border/50 bg-surface px-3 py-1.5">
        <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground mr-1">
          Filters
        </span>
        <Input
          placeholder="Symbol..."
          value={symbolFilter}
          onChange={(e) => setSymbolFilter(e.target.value)}
          className="h-7 w-36 text-caption bg-transparent border-border/50"
        />
        <div className="flex items-center gap-px">
          <Button
            variant={directionFilter === "" ? "default" : "outline"}
            size="sm"
            className="h-6 px-2 text-[10px] rounded-r-none"
            onClick={() => setDirectionFilter("")}
          >
            All
          </Button>
          <Button
            variant={directionFilter === "LONG" ? "default" : "outline"}
            size="sm"
            className="h-6 px-2 text-[10px] rounded-none"
            onClick={() => setDirectionFilter("LONG")}
          >
            Long
          </Button>
          <Button
            variant={directionFilter === "SHORT" ? "default" : "outline"}
            size="sm"
            className="h-6 px-2 text-[10px] rounded-l-none"
            onClick={() => setDirectionFilter("SHORT")}
          >
            Short
          </Button>
        </div>
      </div>

      <ClosedTradesTable
        limit={200}
        filterSymbol={symbolFilter || undefined}
        filterDirection={directionFilter || undefined}
      />
    </div>
  );
}
