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
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Lịch sử lệnh"
        subtitle="Mọi lệnh giả lập đã đóng"
      />

      {/* Inline filter bar */}
      <div className="glass-panel inline-flex items-center gap-3 h-12 px-4">
        <span className="text-[10px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
          Filters
        </span>
        <Input
          placeholder="Symbol..."
          value={symbolFilter}
          onChange={(e) => setSymbolFilter(e.target.value)}
          className="h-8 w-36 bg-[var(--bg-elevated)] border-[var(--border-subtle)] rounded-lg text-[13px]"
        />
        <div className="flex items-center gap-px">
          <Button
            variant={directionFilter === "" ? "default" : "outline"}
            size="sm"
            className="h-7 px-2.5 text-[11px] rounded-r-none"
            onClick={() => setDirectionFilter("")}
          >
            All
          </Button>
          <Button
            variant={directionFilter === "LONG" ? "default" : "outline"}
            size="sm"
            className="h-7 px-2.5 text-[11px] rounded-none"
            onClick={() => setDirectionFilter("LONG")}
          >
            Long
          </Button>
          <Button
            variant={directionFilter === "SHORT" ? "default" : "outline"}
            size="sm"
            className="h-7 px-2.5 text-[11px] rounded-l-none"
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
