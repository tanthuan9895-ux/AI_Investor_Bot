"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import {
  useStrategyConfig,
  useRunBacktest,
  useRunWalkForward,
} from "../hooks/use-strategies";
import { Play, Loader2, Shuffle } from "lucide-react";

type Mode = "backtest" | "walk_forward";

export function BacktestForm() {
  const { data: config } = useStrategyConfig();

  const [mode, setMode] = useState<Mode>("backtest");
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [startDate, setStartDate] = useState("2024-01-01");
  const [endDate, setEndDate] = useState("2024-12-31");
  const [dataSplit, setDataSplit] = useState("IN_SAMPLE");
  const [trainMonths, setTrainMonths] = useState(6);
  const [testMonths, setTestMonths] = useState(2);

  const backtestMutation = useRunBacktest();
  const walkForwardMutation = useRunWalkForward();

  const isSubmitting = backtestMutation.isPending || walkForwardMutation.isPending;
  const strategyVersion = config?.version ?? 1;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (mode === "backtest") {
      backtestMutation.mutate({
        symbol,
        strategy_version: strategyVersion,
        start_date: startDate,
        end_date: endDate,
        data_split: dataSplit,
      });
    } else {
      walkForwardMutation.mutate({
        symbol,
        strategy_version: strategyVersion,
        start_date: startDate,
        end_date: endDate,
        train_months: trainMonths,
        test_months: testMonths,
      });
    }
  }

  return (
    <div className="rounded-md border border-border bg-card p-3">
      <div className="flex items-center gap-2 mb-2">
        <Play className="size-3.5 text-muted-foreground" />
        <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Run Backtest</span>
      </div>
      <form onSubmit={handleSubmit} className="space-y-3">
        {/* Mode toggle */}
        <div className="flex gap-1.5">
          <Button
            type="button"
            variant={mode === "backtest" ? "default" : "outline"}
            size="sm"
            className="h-7 text-caption"
            onClick={() => setMode("backtest")}
          >
            <Play className="size-3" />
            Standard
          </Button>
          <Button
            type="button"
            variant={mode === "walk_forward" ? "default" : "outline"}
            size="sm"
            className="h-7 text-caption"
            onClick={() => setMode("walk_forward")}
          >
            <Shuffle className="size-3" />
            Walk-Forward
          </Button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {/* Symbol */}
          <div className="space-y-1">
            <label className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Symbol</label>
            <Select value={symbol} onValueChange={(v) => setSymbol(v ?? "BTCUSDT")}>
              <SelectTrigger className="h-8 text-caption">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="BTCUSDT">BTCUSDT</SelectItem>
                <SelectItem value="ETHUSDT">ETHUSDT</SelectItem>
                <SelectItem value="SOLUSDT">SOLUSDT</SelectItem>
                <SelectItem value="BNBUSDT">BNBUSDT</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Strategy Version */}
          <div className="space-y-1">
            <label className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Version</label>
            <Input value={`v${strategyVersion}`} disabled className="h-8 text-caption bg-muted/30" />
          </div>

          {/* Start Date */}
          <div className="space-y-1">
            <label className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Start Date</label>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="h-8 text-caption" />
          </div>

          {/* End Date */}
          <div className="space-y-1">
            <label className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">End Date</label>
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="h-8 text-caption" />
          </div>

          {mode === "backtest" && (
            <div className="space-y-1">
              <label className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Data Split</label>
              <Select value={dataSplit} onValueChange={(v) => setDataSplit(v ?? "IN_SAMPLE")}>
                <SelectTrigger className="h-8 text-caption">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="IN_SAMPLE">In-Sample</SelectItem>
                  <SelectItem value="OUT_OF_SAMPLE">Out-of-Sample</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          {mode === "walk_forward" && (
            <>
              <div className="space-y-1">
                <label className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Train Mo.</label>
                <Input
                  type="number"
                  min={1}
                  max={24}
                  value={trainMonths}
                  onChange={(e) => setTrainMonths(parseInt(e.target.value, 10) || 1)}
                  className="h-8 text-caption"
                />
              </div>
              <div className="space-y-1">
                <label className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Test Mo.</label>
                <Input
                  type="number"
                  min={1}
                  max={12}
                  value={testMonths}
                  onChange={(e) => setTestMonths(parseInt(e.target.value, 10) || 1)}
                  className="h-8 text-caption"
                />
              </div>
            </>
          )}
        </div>

        <Button type="submit" disabled={isSubmitting} size="sm" className="h-8">
          {isSubmitting ? (
            <>
              <Loader2 className="size-3 animate-spin" />
              Running...
            </>
          ) : mode === "backtest" ? (
            <>
              <Play className="size-3" />
              Run Backtest
            </>
          ) : (
            <>
              <Shuffle className="size-3" />
              Run Walk-Forward
            </>
          )}
        </Button>

        {backtestMutation.isSuccess && (
          <p className="text-metadata text-success">Backtest completed. ID: {backtestMutation.data.backtest_id}</p>
        )}
        {walkForwardMutation.isSuccess && (
          <p className="text-metadata text-success">Walk-forward completed. ID: {walkForwardMutation.data.backtest_id}</p>
        )}
        {(backtestMutation.isError || walkForwardMutation.isError) && (
          <p className="text-metadata text-danger">Failed to run. Please try again.</p>
        )}
      </form>
    </div>
  );
}
