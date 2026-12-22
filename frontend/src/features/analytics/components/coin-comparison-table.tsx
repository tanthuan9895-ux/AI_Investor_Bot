"use client";

import { money, pct, rMultiple, toneClass } from "@/lib/num";
import { coinBase } from "@/lib/trading-labels";
import { Card, CardHead, Chip, Dash, Empty, Failed, Rows } from "@/features/learning/components/ui";
import type { CoinComparison } from "@/types";

const num = (v: number | null | undefined, f: (x: number) => string) => (v == null ? <Dash /> : f(v));

/**
 * Closed paper trades per coin for the month (GET /api/analytics/coins).
 * Ratios are hidden when the API flags the sample as too small (insufficient_sample).
 */
export function CoinComparisonTable({ data, loading, error, retry }: {
  data: CoinComparison | undefined; loading: boolean; error: boolean; retry: () => void;
}) {
  const entries = Object.entries(data?.coins ?? {}).sort(([a], [b]) => a.localeCompare(b));
  return (
    <Card label="So sánh theo coin">
      <CardHead title="So sánh theo coin">
        <span className="fx-caption">USDT · lời gộp và ròng sau chi phí mô phỏng</span>
      </CardHead>
      {loading ? <Rows n={4} /> :
        error ? <Failed what="bảng so sánh coin" retry={retry} /> :
        entries.length === 0 ? <div className="mt-4"><Empty title="Chưa có dữ liệu coin trong tháng này" /></div> : (
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="fx-table">
              <thead>
                <tr>
                  <th>Coin</th>
                  <th className="num">Lệnh đóng</th>
                  <th className="num">Tỉ lệ thắng</th>
                  <th className="num fx-hide-sm">Lời gộp</th>
                  <th className="num fx-hide-sm">Chi phí</th>
                  <th className="num">Ròng</th>
                  <th className="num fx-hide-sm" title="Trượt giá trung bình, điểm cơ bản">Trượt giá TB</th>
                  <th className="num fx-hide-sm">Profit Factor</th>
                  <th className="num fx-hide-sm">R trung bình</th>
                  <th className="num fx-hide-sm" title="Lời/lỗ ròng trung bình mỗi lệnh">Kỳ vọng</th>
                  <th className="fx-hide-sm">Mẫu</th>
                </tr>
              </thead>
              <tbody>
                {entries.map(([symbol, p]) => {
                  const none = p.closed_trades === 0;
                  const hide = none || p.insufficient_sample;
                  return (
                    <tr key={symbol}>
                      <td>
                        <span className="inline-flex items-center gap-3">
                          <span className="fx-coin-mark" style={{ width: 30, height: 30, fontSize: 10 }}>{coinBase(symbol)}</span>
                          <span>
                            {coinBase(symbol)}
                            {p.insufficient_sample && !none && <span className="fx-show-sm ml-2 text-[11px] c-warn">Mẫu nhỏ · {p.sample_size}</span>}
                          </span>
                        </span>
                      </td>
                      <td className="num">{p.closed_trades}</td>
                      <td className="num">{hide ? <Dash /> : pct(p.win_rate)}</td>
                      <td className={`num fx-hide-sm ${toneClass(p.gross_pnl)}`}>{none ? <Dash /> : num(p.gross_pnl, (v) => money(v))}</td>
                      <td className="num fx-hide-sm">{none ? <Dash /> : num(p.total_costs, (v) => money(v, { sign: false }))}</td>
                      <td className={`num ${toneClass(p.net_pnl)}`}>{none ? <Dash /> : num(p.net_pnl, (v) => money(v))}</td>
                      <td className="num fx-hide-sm">{num(p.avg_slippage_bps, (v) => `${money(v, { sign: false })} bps`)}</td>
                      <td className="num fx-hide-sm">{hide ? <Dash /> : num(p.profit_factor, (v) => money(v, { sign: false }))}</td>
                      <td className="num fx-hide-sm">{hide ? <Dash /> : rMultiple(p.avg_r_multiple, true)}</td>
                      <td className="num fx-hide-sm">{hide ? <Dash /> : num(p.expectancy, (v) => money(v))}</td>
                      <td className="fx-hide-sm">
                        {none ? <span className="fx-caption">Chưa có lệnh</span> :
                          p.insufficient_sample ? <Chip tone="warn" title="Mẫu quá nhỏ: tỉ lệ thắng, Profit Factor, R và kỳ vọng được ẩn">Mẫu nhỏ · {p.sample_size}</Chip> :
                          <span className="fx-caption num">{p.sample_size} lệnh</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      <p className="fx-caption mt-3 leading-relaxed">
        Tỉ lệ thắng, Profit Factor, R trung bình và kỳ vọng được ẩn khi coin có quá ít lệnh đóng để tránh kết luận sai.
        Sụt giảm chỉ theo dõi ở cấp danh mục, không theo từng coin.
      </p>
    </Card>
  );
}
