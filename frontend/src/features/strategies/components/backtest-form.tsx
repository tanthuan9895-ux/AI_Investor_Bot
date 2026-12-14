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
    <div className="rounded-lg bg-surface-1 p-5">
      <div className="flex items-center gap-2 mb-3">
        <Play className="size-3.5 text-tm" />
        <span className="text-[11px] font-medium uppercase tracking-wider text-tm">Run Backtest</span>
      </div>
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Mode toggle */}
        <div className="flex gap-1.5">
          <Button
            type="button"
            variant={mode === "backtest" ? "default" : "outline"}
            size="sm"
            className="h-7 text-[13px]"
            onClick={() => setMode("backtest")}
          >
            <Play className="size-3" />
            Standard
          </Button>
          <Button
            type="button"
            variant={mode === "walk_forward" ? "default" : "outline"}
            size="sm"
            className="h-7 text-[13px]"
            onClick={() => setMode("walk_forward")}
          >
            <Shuffle className="size-3" />
            Walk-Forward
          </Button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {/* Symbol */}
          <div className="space-y-1">
            <label className="text-[11px] font-medium uppercase tracking-wider text-tm">Symbol</label>
            <Select value={symbol} onValueChange={(v) => setSymbol(v ?? "BTCUSDT")}>
              <SelectTrigger className="h-8 text-[13px]">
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
            <label className="text-[11px] font-medium uppercase tracking-wider text-tm">Version</label>
            <Input value={`v${strategyVersion}`} disabled className="h-8 text-[13px] bg-surface-2/50" />
          </div>

          {/* Start Date */}
          <div className="space-y-1">
            <label className="text-[11px] font-medium uppercase tracking-wider text-tm">Start Date</label>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="h-8 text-[13px]" />
          </div>

          {/* End Date */}
          <div className="space-y-1">
            <label className="text-[11px] font-medium uppercase tracking-wider text-tm">End Date</label>
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="h-8 text-[13px]" />
          </div>

          {mode === "backtest" && (
            <div className="space-y-1">
              <label className="text-[11px] font-medium uppercase tracking-wider text-tm">Data Split</label>
              <Select value={dataSplit} onValueChange={(v) => setDataSplit(v ?? "IN_SAMPLE")}>
                <SelectTrigger className="h-8 text-[13px]">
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
                <label className="text-[11px] font-medium uppercase tracking-wider text-tm">Train Mo.</label>
                <Input
                  type="number"
                  min={1}
                  max={24}
                  value={trainMonths}
                  onChange={(e) => setTrainMonths(parseInt(e.target.value, 10) || 1)}
                  className="h-8 text-[13px]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium uppercase tracking-wider text-tm">Test Mo.</label>
                <Input
                  type="number"
                  min={1}
                  max={12}
                  value={testMonths}
                  onChange={(e) => setTestMonths(parseInt(e.target.value, 10) || 1)}
                  className="h-8 text-[13px]"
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
          <p className="text-[11px] text-positive">Backtest completed. ID: {backtestMutation.data.backtest_id}</p>
        )}
        {walkForwardMutation.isSuccess && (
          <p className="text-[11px] text-positive">Walk-forward completed. ID: {walkForwardMutation.data.backtest_id}</p>
        )}
        {(backtestMutation.isError || walkForwardMutation.isError) && (
          <p className="text-[11px] text-negative">Failed to run. Please try again.</p>
        )}
      </form>
    </div>
  );
}
