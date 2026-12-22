"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CircleCheck, History, Loader2, Play } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { money, toneClass } from "@/lib/num";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRunBacktest, useRunWalkForward, useStrategyConfig } from "../hooks/use-strategies";
import { backtestErrorLabel, splitLabel } from "../lib/labels";
import { Card } from "./fx-bits";

const S = ICON_STROKE;
type Mode = "backtest" | "walk_forward";

const SYMBOLS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"];
const SPLITS = ["IN_SAMPLE", "OUT_OF_SAMPLE"];

function Field({ label, htmlFor, children, hint, error }: {
  label: string; htmlFor?: string; children: React.ReactNode; hint?: string; error?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-[13px] fx-muted-2">{label}</label>
      {children}
      {error ? <span className="text-[12px] c-loss" role="alert">{error}</span> : hint && <span className="fx-caption">{hint}</span>}
    </div>
  );
}

/** Pure form validation; returns Vietnamese messages keyed by field. */
export function validateBacktestForm(f: {
  mode: Mode; version: string; startDate: string; endDate: string; trainMonths: string; testMonths: string; today?: string;
}): Record<string, string> {
  const e: Record<string, string> = {};
  const v = Number(f.version);
  if (!f.version || !Number.isInteger(v) || v < 1) e.version = "Nhập số phiên bản (số nguyên từ 1).";
  if (!f.startDate) e.startDate = "Chọn ngày bắt đầu.";
  if (!f.endDate) e.endDate = "Chọn ngày kết thúc.";
  if (f.startDate && f.endDate && f.startDate >= f.endDate) e.endDate = "Ngày kết thúc phải sau ngày bắt đầu.";
  const today = f.today ?? new Date().toISOString().slice(0, 10);
  if (f.endDate && f.endDate > today) e.endDate = "Ngày kết thúc không được ở tương lai.";
  if (f.mode === "walk_forward") {
    const tr = Number(f.trainMonths);
    const te = Number(f.testMonths);
    if (!Number.isInteger(tr) || tr < 1 || tr > 24) e.trainMonths = "Số tháng huấn luyện từ 1 đến 24.";
    if (!Number.isInteger(te) || te < 1 || te > 12) e.testMonths = "Số tháng kiểm tra từ 1 đến 12.";
    if (!e.trainMonths && !e.testMonths && !e.endDate && f.startDate && f.endDate) {
      const days = (Date.parse(f.endDate) - Date.parse(f.startDate)) / 86_400_000;
      if (days < (tr + te) * 30) e.endDate = `Khoảng thời gian cần ít nhất ${tr + te} tháng cho một cửa sổ huấn luyện + kiểm tra.`;
    }
  }
  return e;
}

export function BacktestForm() {
  const { data: config } = useStrategyConfig();

  const [mode, setMode] = useState<Mode>("backtest");
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [version, setVersion] = useState("");
  const [startDate, setStartDate] = useState("2024-01-01");
  const [endDate, setEndDate] = useState("2024-12-31");
  const [dataSplit, setDataSplit] = useState("IN_SAMPLE");
  const [trainMonths, setTrainMonths] = useState("6");
  const [testMonths, setTestMonths] = useState("2");
  const [touched, setTouched] = useState(false);

  // default to the running version once the config arrives
  useEffect(() => {
    if (config && version === "") setVersion(String(config.version));
  }, [config, version]);

  const backtest = useRunBacktest();
  const walkForward = useRunWalkForward();
  const busy = backtest.isPending || walkForward.isPending;
  const errors = validateBacktestForm({ mode, version, startDate, endDate, trainMonths, testMonths });
  const shown = touched ? errors : {};

  const activeNotReplayable = !!config && !!config.strategy_type && config.strategy_type !== "PULLBACK"
    && Number(version) === config.version;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (Object.keys(errors).length) return;
    backtest.reset();
    walkForward.reset();
    const base = { symbol, strategy_version: Number(version), start_date: startDate, end_date: endDate };
    if (mode === "backtest") backtest.mutate({ ...base, data_split: dataSplit });
    else walkForward.mutate({ ...base, train_months: Number(trainMonths), test_months: Number(testMonths) });
  }

  const err = backtest.error ?? walkForward.error;
  const fieldCls = (k: string) => `h-[36px] text-[13px] ${shown[k] ? "border-[rgba(248,113,113,0.6)]" : ""}`;

  return (
    <Card label="Chạy backtest">
      <div className="fx-card-head flex-wrap">
        <h2 className="fx-card-title lg">Chạy backtest</h2>
        <div className="fx-seg sm" role="tablist" aria-label="Kiểu kiểm tra">
          <button type="button" role="tab" aria-selected={mode === "backtest"} data-active={mode === "backtest"}
            onClick={() => setMode("backtest")}>Backtest một giai đoạn</button>
          <button type="button" role="tab" aria-selected={mode === "walk_forward"} data-active={mode === "walk_forward"}
            onClick={() => setMode("walk_forward")}>Walk-forward</button>
        </div>
      </div>
      <p className="mt-2 flex items-start gap-2 text-[13px] leading-relaxed fx-muted-2">
        <History size={14} strokeWidth={S} className="mt-0.5 flex-none" />
        <span>
          Backtest là mô phỏng trên dữ liệu quá khứ, không đặt lệnh và không ảnh hưởng tới chạy thử PAPER.
          {mode === "walk_forward" && " Walk-forward chia giai đoạn thành nhiều cửa sổ: tối ưu trên phần huấn luyện, đo kết quả trên phần kiểm tra ngay sau đó."}
          {" "}Kết quả quá khứ không bảo đảm kết quả tương lai.
        </span>
      </p>

      <form onSubmit={submit} noValidate className="mt-5 flex flex-col gap-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <Field label="Cặp giao dịch">
            <Select value={symbol} onValueChange={(v) => setSymbol(v ?? "BTCUSDT")}>
              <SelectTrigger className="h-[36px] text-[13px]" aria-label="Cặp giao dịch"><SelectValue /></SelectTrigger>
              <SelectContent>
                {SYMBOLS.map((s) => <SelectItem key={s} value={s}>{s.replace("USDT", "/USDT")}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Phiên bản chiến lược" htmlFor="bt-version" error={shown.version} hint={config ? `Đang chạy: v${config.version}` : undefined}>
            <Input id="bt-version" inputMode="numeric" value={version} onChange={(e) => setVersion(e.target.value.trim())}
              aria-invalid={!!shown.version} className={fieldCls("version")} />
          </Field>
          <Field label="Từ ngày" htmlFor="bt-start" error={shown.startDate}>
            <Input id="bt-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)}
              aria-invalid={!!shown.startDate} className={fieldCls("startDate")} />
          </Field>
          <Field label="Đến ngày" htmlFor="bt-end" error={shown.endDate}>
            <Input id="bt-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)}
              aria-invalid={!!shown.endDate} className={fieldCls("endDate")} />
          </Field>
          {mode === "backtest" ? (
            <Field label="Phần dữ liệu" hint="Trong mẫu: dữ liệu dùng để phát triển. Ngoài mẫu: dữ liệu để kiểm chứng.">
              <Select value={dataSplit} onValueChange={(v) => setDataSplit(v ?? "IN_SAMPLE")}>
                <SelectTrigger className="h-[36px] text-[13px]" aria-label="Phần dữ liệu"><SelectValue>{splitLabel(dataSplit)}</SelectValue></SelectTrigger>
                <SelectContent>
                  {SPLITS.map((s) => <SelectItem key={s} value={s}>{splitLabel(s)}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          ) : (
            <>
              <Field label="Tháng huấn luyện" htmlFor="bt-train" error={shown.trainMonths}>
                <Input id="bt-train" type="number" min={1} max={24} value={trainMonths} onChange={(e) => setTrainMonths(e.target.value)}
                  aria-invalid={!!shown.trainMonths} className={fieldCls("trainMonths")} />
              </Field>
              <Field label="Tháng kiểm tra" htmlFor="bt-test" error={shown.testMonths}>
                <Input id="bt-test" type="number" min={1} max={12} value={testMonths} onChange={(e) => setTestMonths(e.target.value)}
                  aria-invalid={!!shown.testMonths} className={fieldCls("testMonths")} />
              </Field>
            </>
          )}
        </div>

        {activeNotReplayable && (
          <div className="flex items-start gap-2 text-[13px] c-warn">
            <AlertTriangle size={14} strokeWidth={S} className="mt-0.5 flex-none" />
            <span>
              v{config?.version} là chiến lược loại {config?.strategy_type}. Công cụ backtest ở đây chỉ mô phỏng loại PULLBACK,
              nên máy chủ sẽ từ chối yêu cầu này. Backtest của chiến lược đang chạy nằm trong báo cáo nghiên cứu.
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busy}>
            {busy ? <><Loader2 className="size-4 animate-spin" />Đang chạy…</> :
              <><Play size={16} strokeWidth={S} />{mode === "backtest" ? "Chạy backtest" : "Chạy walk-forward"}</>}
          </Button>
          {busy && <span className="fx-caption">Có thể mất vài chục giây.</span>}
        </div>

        {backtest.isSuccess && (
          <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
            <span className="inline-flex items-center gap-2 c-gain"><CircleCheck size={14} strokeWidth={S} />Đã chạy xong backtest #{backtest.data.backtest_id}</span>
            <span className="fx-muted-2 num">{backtest.data.total_trades} lệnh</span>
            <span className="fx-muted-2 num">Lời/lỗ ròng <span className={toneClass(backtest.data.net_pnl)}>{money(backtest.data.net_pnl)}</span> USDT</span>
            <span className="fx-muted-2 num">Profit Factor {money(backtest.data.profit_factor, { sign: false })}</span>
          </div>
        )}
        {walkForward.isSuccess && (
          <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
            <span className="inline-flex items-center gap-2 c-gain"><CircleCheck size={14} strokeWidth={S} />Đã chạy xong walk-forward #{walkForward.data.backtest_id}</span>
            <span className="fx-muted-2 num">{walkForward.data.windows} cửa sổ · {walkForward.data.total_test_trades} lệnh kiểm tra</span>
            <span className="fx-muted-2 num">Lời/lỗ ròng phần kiểm tra <span className={toneClass(walkForward.data.total_test_pnl)}>{money(walkForward.data.total_test_pnl)}</span> USDT</span>
            <span className="fx-muted-2 num">Profit Factor trung bình {money(walkForward.data.avg_test_profit_factor, { sign: false })}</span>
          </div>
        )}
        {err && (
          <div role="alert" className="flex items-start gap-2 text-[13px] c-loss">
            <AlertTriangle size={14} strokeWidth={S} className="mt-0.5 flex-none" />
            <span>{backtestErrorLabel(err instanceof Error ? err.message : null)}</span>
          </div>
        )}
      </form>
    </Card>
  );
}
