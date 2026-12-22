"use client";

import { useState, type ReactNode } from "react";
import { money, pct, price, rMultiple, toneClass } from "@/lib/num";
import { coinBase, exitReasonLabel, pairLabel } from "@/lib/trading-labels";
import { PageHeader } from "@/components/layout/page-header";
import { DirectionChip } from "@/components/common/direction-chip";
import { useOutcomes, usePerformance, usePerformanceComparison } from "../hooks/use-learning";
import type { PerformanceOverall, PerformanceResponse } from "../api/learning-api";
import { MIN_SAMPLE, populationLabel, regimeLabel } from "../lib/labels";
import { Card, CardHead, Dash, Empty, Failed, Meters, Rows, SampleWarn, Seg } from "./ui";

const POPS = [
  { value: "EXECUTED", label: "Đã vào lệnh" },
  { value: "WATCHLIST", label: "Theo dõi" },
  { value: "REJECTED", label: "Bị loại" },
] as const;
type Pop = (typeof POPS)[number]["value"];

const COINS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"] as const;

/* ---------- display helpers (no metric is computed here) ---------- */

const has = (m: PerformanceOverall | undefined): m is PerformanceOverall => !!m && m.total_trades > 0;

function pfText(m: PerformanceOverall | undefined): ReactNode {
  if (!has(m)) return <Dash />;
  if (m.profit_factor == null) return <span className="fx-muted" title={m.loss_count === 0 ? "Chưa có lệnh lỗ nên chưa tính được" : undefined}>—</span>;
  return money(m.profit_factor, { sign: false, d: 2 });
}
const wrText = (m: PerformanceOverall | undefined) => (has(m) ? pct(m.win_rate) : "—");
const expText = (m: PerformanceOverall | undefined) => (has(m) ? rMultiple(m.expectancy_r, true) : "—");
const netText = (m: PerformanceOverall | undefined) => (has(m) && m.total_net_pnl != null ? `${money(m.total_net_pnl)} USDT` : "—");

/* ---------- three populations ---------- */

function CompareCard() {
  const q = usePerformanceComparison();
  const cols: [Pop, PerformanceOverall | undefined][] = [
    ["EXECUTED", q.data?.executed?.overall], ["WATCHLIST", q.data?.watchlist?.overall], ["REJECTED", q.data?.rejected?.overall],
  ];
  const rows: { label: string; hint: string; cell: (m: PerformanceOverall | undefined) => ReactNode; tone?: (m: PerformanceOverall | undefined) => string }[] = [
    { label: "Số lệnh", hint: "Số kết quả đã đóng trong nhóm", cell: (m) => (m ? String(m.total_trades) : "—") },
    { label: "Tỉ lệ thắng", hint: "Lệnh thắng / lệnh đã đóng", cell: wrText },
    { label: "Profit Factor", hint: "Tổng lời / tổng lỗ, sau phí", cell: pfText },
    { label: "Kỳ vọng mỗi lệnh", hint: "Lời/lỗ trung bình mỗi lệnh, tính theo R (1 R = mức rủi ro của lệnh)", cell: expText,
      tone: (m) => (has(m) ? toneClass(m.expectancy_r) : "") },
    { label: "Lời/lỗ ròng", hint: "Sau phí, USDT", cell: netText, tone: (m) => (has(m) ? toneClass(m.total_net_pnl) : "") },
  ];

  return (
    <Card label="So sánh ba nhóm tín hiệu">
      <CardHead title="Tín hiệu được vào lệnh có tốt hơn tín hiệu bị bỏ qua không?" />
      <div className="fx-caption mt-1">Nhóm theo dõi và bị loại là kết quả giả định: hệ thống mô phỏng điều gì sẽ xảy ra nếu đã vào lệnh. Không có lệnh thật nào.</div>
      {q.isLoading ? <Rows n={5} /> : q.isError ? <Failed what="so sánh các nhóm" retry={() => q.refetch()} /> : (
        <div className="overflow-x-auto" tabIndex={0}>
          <table className="fx-table">
            <thead>
              <tr>
                <th>Chỉ số</th>
                {cols.map(([p, m]) => (
                  <th key={p} className="num">
                    {populationLabel(p)}
                    {m && m.total_trades > 0 && m.total_trades < MIN_SAMPLE && <div className="mt-1"><SampleWarn trades={m.total_trades} short /></div>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label}>
                  <td className="fx-muted-2" title={r.hint}>{r.label}</td>
                  {cols.map(([p, m]) => <td key={p} className={`num ${r.tone?.(m) ?? ""}`}>{r.cell(m)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

/* ---------- breakdown ---------- */

const DIMS = [
  { value: "by_symbol", label: "Theo coin" },
  { value: "by_regime", label: "Trạng thái thị trường" },
  { value: "by_exit_reason", label: "Lý do đóng" },
] as const;
type Dim = (typeof DIMS)[number]["value"];

const groupName = (d: Dim, k: string) => (d === "by_symbol" ? pairLabel(k) : d === "by_regime" ? regimeLabel(k) : exitReasonLabel(k));

function RDistribution({ r }: { r: PerformanceResponse["r_distribution"] | undefined }) {
  if (!r || Object.keys(r).length === 0) return null;
  const v = (k: string) => (r[k] == null ? "—" : rMultiple(r[k], true));
  return (
    <div className="fx-caption mt-4 flex flex-wrap gap-x-4 gap-y-1">
      <span>Phân bố R:</span>
      <span>thấp nhất <span className="num fx-muted-2">{v("min")}</span></span>
      <span>trung vị <span className="num fx-muted-2">{v("median")}</span></span>
      <span>cao nhất <span className="num fx-muted-2">{v("max")}</span></span>
      {r.positive_count != null && <span>dương <span className="num fx-muted-2">{r.positive_count}</span></span>}
      {r.negative_count != null && <span>âm <span className="num fx-muted-2">{r.negative_count}</span></span>}
    </div>
  );
}

function BreakdownCard() {
  const [pop, setPop] = useState<Pop>("EXECUTED");
  const [dim, setDim] = useState<Dim>("by_symbol");
  const q = usePerformance(pop);
  const groups = Object.entries(q.data?.[dim] ?? {}).sort((a, b) => b[1].total_trades - a[1].total_trades);

  return (
    <Card label="Kết quả theo nhóm">
      <CardHead title="Kết quả theo nhóm">
        <div className="flex flex-wrap items-center gap-2">
          <Seg value={pop} onChange={setPop} options={POPS} label="Nhóm tín hiệu" />
          <Seg value={dim} onChange={setDim} options={DIMS} label="Chia theo" />
        </div>
      </CardHead>
      <div className="fx-caption mt-1">{populationLabel(pop)} · sau phí · tỉ lệ dưới {MIN_SAMPLE} lệnh chưa đáng tin</div>
      {q.isLoading ? <Rows /> : q.isError ? <Failed what="kết quả theo nhóm" retry={() => q.refetch()} /> :
        groups.length === 0 ? (
          <div className="mt-4"><Empty title="Chưa có kết quả nào trong nhóm này"
            text={pop === "EXECUTED" ? "Bảng sẽ có dữ liệu khi chiến lược đóng lệnh giả lập đầu tiên." : "Kết quả giả định được ghi khi tín hiệu bị bỏ qua đi hết vòng đời."} /></div>
        ) : (
          <>
            <div className="overflow-x-auto" tabIndex={0}>
              <table className="fx-table">
                <thead>
                  <tr>
                    <th>Nhóm</th><th className="num">Lệnh</th><th className="num">Tỉ lệ thắng</th>
                    <th className="num fx-hide-sm">Profit Factor</th><th className="num">Kỳ vọng</th><th className="num fx-hide-sm">Lời/lỗ ròng</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map(([k, m]) => (
                    <tr key={k}>
                      <td>
                        <div className="flex items-center gap-3">
                          {dim === "by_symbol" && <span className="fx-coin-mark" style={{ width: 32, height: 32 }}>{coinBase(k)}</span>}
                          <span>{groupName(dim, k)}</span>
                        </div>
                      </td>
                      <td className="num">{m.total_trades}<div><SampleWarn trades={m.total_trades} short /></div></td>
                      <td className="num">{wrText(m)}</td>
                      <td className="num fx-hide-sm">{pfText(m)}</td>
                      <td className={`num ${has(m) ? toneClass(m.expectancy_r) : ""}`}>{expText(m)}</td>
                      <td className={`num fx-hide-sm ${has(m) ? toneClass(m.total_net_pnl) : ""}`}>{netText(m)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <RDistribution r={q.data?.r_distribution} />
          </>
        )}
    </Card>
  );
}

/* ---------- outcomes ---------- */

function OutcomesCard() {
  const [pop, setPop] = useState<"all" | Pop>("all");
  const [coin, setCoin] = useState<"all" | (typeof COINS)[number]>("all");
  const q = useOutcomes({ population: pop === "all" ? undefined : pop, symbol: coin === "all" ? undefined : coin, limit: 100 });
  const rows = q.data?.outcomes ?? [];

  return (
    <Card label="Kết quả từng tín hiệu">
      <CardHead title="Kết quả từng tín hiệu">
        <div className="flex flex-wrap items-center gap-2">
          <Seg value={pop} onChange={setPop} options={[{ value: "all", label: "Tất cả" }, ...POPS]} label="Nhóm tín hiệu" />
          <Seg value={coin} onChange={setCoin} label="Coin"
            options={[{ value: "all", label: "Mọi coin" }, ...COINS.map((c) => ({ value: c, label: coinBase(c) }))]} />
        </div>
      </CardHead>
      <div className="fx-caption mt-1">100 kết quả gần nhất · giá USDT · R = lời/lỗ chia cho mức rủi ro của lệnh</div>
      {q.isLoading ? <Rows n={6} /> : q.isError ? <Failed what="kết quả tín hiệu" retry={() => q.refetch()} /> :
        rows.length === 0 ? <div className="mt-4"><Empty title="Không có kết quả nào khớp bộ lọc" text="Thử chọn nhóm hoặc coin khác." /></div> : (
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="fx-table">
              <thead>
                <tr>
                  <th>Cặp</th><th className="fx-hide-sm">Nhóm</th><th>Hướng</th>
                  <th className="num fx-hide-sm">Giá vào</th><th className="num fx-hide-sm">Giá ra</th>
                  <th className="num">Lời/lỗ ròng</th><th className="num">R</th>
                  <th className="fx-hide-sm">Thị trường</th><th className="fx-hide-sm">Lý do đóng</th><th className="num fx-hide-sm">Điểm</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o.signal_uid}>
                    <td>
                      <div className="flex items-center gap-3">
                        <span className="fx-coin-mark" style={{ width: 32, height: 32 }}>{coinBase(o.symbol)}</span>
                        <div>
                          <div className="whitespace-nowrap">{pairLabel(o.symbol)}</div>
                          {o.is_hypothetical && <div className="fx-caption">giả định</div>}
                          <div className="fx-caption fx-show-sm">{populationLabel(o.population)}</div>
                        </div>
                      </div>
                    </td>
                    <td className="fx-hide-sm fx-muted-2">{populationLabel(o.population)}</td>
                    <td><DirectionChip direction={o.direction} /></td>
                    <td className="num fx-hide-sm">{price(o.entry_price)}</td>
                    <td className="num fx-hide-sm">{o.exit_price == null ? <Dash /> : price(o.exit_price)}</td>
                    <td className={`num ${toneClass(o.net_pnl)}`}>{o.net_pnl == null ? <Dash /> : money(o.net_pnl)}</td>
                    <td className={`num ${toneClass(o.r_multiple)}`}>{o.r_multiple == null ? <Dash /> : rMultiple(o.r_multiple, true)}</td>
                    <td className="fx-hide-sm fx-muted-2">{regimeLabel(o.market_regime)}</td>
                    <td className="fx-hide-sm fx-muted-2">{exitReasonLabel(o.exit_reason)}</td>
                    <td className="num fx-hide-sm">{o.score_total == null ? <Dash /> : money(o.score_total, { sign: false, d: 1 })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </Card>
  );
}

/* ---------- page ---------- */

export function PatternsView() {
  const cmp = usePerformanceComparison();
  const ex = cmp.data?.executed?.overall?.total_trades ?? null;

  return (
    <>
      <PageHeader title="Quy luật" subtitle="Kết quả lệnh được nhóm theo coin, trạng thái thị trường và lý do đóng để tìm quy luật. Chỉ giao dịch giả lập (PAPER)."
        actions={
          <Meters items={[
            { label: "Mẫu thống kê", value: `${ex ?? "—"} / ${MIN_SAMPLE}`, fill: ex == null ? 0 : (ex / MIN_SAMPLE) * 100,
              hint: `Lệnh đã đóng của nhóm đã vào lệnh; kết quả chỉ đáng tin từ ${MIN_SAMPLE} lệnh` },
          ]} />
        } />
      <CompareCard />
      <BreakdownCard />
      <OutcomesCard />
    </>
  );
}
