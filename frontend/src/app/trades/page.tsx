"use client";

import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ClosedTradesTable } from "@/features/portfolio/components/closed-trades-table";

type DirectionFilter = "" | "LONG" | "SHORT";

export default function TradesPage() {
  const [symbolFilter, setSymbolFilter] = useState("");
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>("");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Trade History"
        subtitle="All Paper Trades"
      />

      <Card>
        <CardContent>
          <div className="flex flex-wrap items-center gap-3">
            <Input
              placeholder="Filter by symbol..."
              value={symbolFilter}
              onChange={(e) => setSymbolFilter(e.target.value)}
              className="w-48"
            />
            <div className="flex items-center gap-1">
              <Button
                variant={directionFilter === "" ? "default" : "outline"}
                size="sm"
                onClick={() => setDirectionFilter("")}
              >
                All
              </Button>
              <Button
                variant={directionFilter === "LONG" ? "default" : "outline"}
                size="sm"
                onClick={() => setDirectionFilter("LONG")}
              >
                Long
              </Button>
              <Button
                variant={directionFilter === "SHORT" ? "default" : "outline"}
                size="sm"
                onClick={() => setDirectionFilter("SHORT")}
              >
                Short
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <ClosedTradesTable
        limit={200}
        filterSymbol={symbolFilter || undefined}
        filterDirection={directionFilter || undefined}
      />

      <p className="text-center text-xs text-muted-foreground">
        Paper Trading — All results shown are simulated and do not represent real money.
      </p>
    </div>
  );
}
