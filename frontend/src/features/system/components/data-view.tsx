"use client";

import { useState } from "react";
import { Calculator, Download, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { coinBase } from "@/lib/trading-labels";
import { Card, CardHead, Failed, Meters, Rows } from "@/features/learning/components/ui";
import {
  useBackfillStatus, useDataFreshness, useDataStats, useTriggerBackfill, useTriggerCollect, useTriggerComputeIndicators,
} from "../hooks/use-system";
import { TF_LABEL, duration } from "../model";
import { Status } from "./bits";

const S = ICON_STROKE;
const count = (n: number | null | undefined) => (n == null ? "—" : n.toLocaleString("vi-VN"));
const day = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("vi-VN", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" }) : "—";
const TF_ORDER: Record<string, number> = { "1h": 0, "4h": 1, "1d": 2 };

export function DataView() {
  const fr = useDataFreshness();
  const stats = useDataStats();
  const series = fr.data?.details ?? [];
  const pairs = stats.data?.pairs ?? [];
  const freshCount = series.filter((d) => d.is_fresh).length;

  const rows = [...series].sort((a, b) => a.symbol.localeCompare(b.symbol) || TF_ORDER[a.timeframe] - TF_ORDER[b.timeframe])
    .map((d) => ({ ...d, stat: pairs.find((p) => p.symbol === d.symbol && p.timeframe === d.timeframe) }));
  const totalCandles = pairs.reduce((s, p) => s + p.candles, 0);
  const totalIndicators = pairs.reduce((s, p) => s + p.indicators, 0);
  const earliest = pairs.map((p) => p.earliest).filter(Boolean).sort()[0] ?? null;
  const gaps = series.reduce((s, d) => s + (d.gap_count ?? 0), 0);

  return (
    <>
      <PageHeader
        title="Nguồn dữ liệu"
        subtitle="Giá và nến từ API công khai của Binance cho BTC, ETH, SOL, BNB. Bot chỉ tạo tín hiệu khi mọi chuỗi dữ liệu đều mới."
        actions={
          <Meters items={[
            { label: "Chuỗi dữ liệu mới", value: series.length ? `${freshCount} / ${series.length}` : "—", fill: series.length ? (freshCount / series.length) * 100 : 0 },
            { label: "Tạo tín hiệu", value: fr.data ? (fr.data.signal_generation_allowed ? "Được phép" : "Tạm chặn") : "—", fill: fr.data?.signal_generation_allowed ? 100 : 0 },
          ]} />
        }
      />

      <section className="fx-card" aria-label="Tổng quan dữ liệu">
        <div className="fx-strip">
          {[
            ["Tổng số nến", count(pairs.length ? totalCandles : null)],
            ["Nến đã có chỉ báo", count(pairs.length ? totalIndicators : null)],
            ["Dữ liệu từ", day(earliest)],
            ["Khoảng trống", series.length ? count(gaps) : "—"],
            ["Chuỗi theo dõi", series.length ? `${series.length}` : "—"],
          ].map(([k, v]) => (
            <div key={k}>
              <div className="fx-metric-label">{k}</div>
              <div className="mt-2 text-[22px] font-light num">{v}</div>
            </div>
          ))}
        </div>
      </section>

      <Card label="Độ mới dữ liệu">
        <CardHead title="Từng chuỗi dữ liệu">
          <span className="fx-caption">Một chuỗi là “cũ” khi nến đóng gần nhất trễ hơn mức cho phép</span>
        </CardHead>
        {fr.isLoading ? <Rows n={6} /> : fr.isError ? <Failed what="độ mới dữ liệu" retry={() => fr.refetch()} /> : rows.length === 0 ? (
          <p className="mt-4 text-[13px] fx-muted">Chưa có dữ liệu nào được thu thập.</p>
        ) : (
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="fx-table">
              <thead>
                <tr>
                  <th>Cặp</th><th>Khung nến</th><th>Trạng thái</th><th className="num">Độ trễ</th>
                  <th className="num fx-hide-sm">Cho phép</th><th className="num">Số nến</th>
                  <th className="num fx-hide-sm">Khoảng trống</th><th className="fx-hide-sm">Từ ngày</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((d) => (
                  <tr key={`${d.symbol}-${d.timeframe}`}>
                    <td><span className="flex items-center gap-3"><span className="fx-coin-mark" style={{ width: 34, height: 34 }}>{coinBase(d.symbol)}</span>{coinBase(d.symbol)}/USDT</span></td>
                    <td>{TF_LABEL[d.timeframe] ?? d.timeframe}</td>
                    <td><Status tone={d.is_fresh ? "gain" : "loss"}>{d.is_fresh ? "Mới" : "Cũ"}</Status></td>
                    <td className="num">{duration(d.staleness_seconds)}</td>
                    <td className="num fx-hide-sm fx-muted-2">{duration(d.max_staleness_seconds)}</td>
                    <td className="num">{count(d.candle_count ?? d.stat?.candles)}</td>
                    <td className={`num fx-hide-sm ${d.gap_count ? "c-warn" : "fx-muted-2"}`}>{count(d.gap_count)}</td>
                    <td className="fx-hide-sm fx-muted-2 num">{day(d.stat?.earliest)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-3 fx-caption">
          Độ trễ tính từ lúc nến gần nhất mở; “Cho phép” là độ trễ tối đa trước khi chuỗi bị coi là cũ. Khoảng trống là số nến bị thiếu trong lịch sử, như backend báo.
        </div>
      </Card>

      <DataActions />
    </>
  );
}

function Result({ m, ok }: { m: { isPending: boolean; isSuccess: boolean; isError: boolean; error: Error | null; data?: { message?: string } }; ok: string }) {
  if (m.isPending) return <span className="inline-flex items-center gap-1 fx-caption"><Loader2 size={12} className="animate-spin" />Đang chạy…</span>;
  if (m.isSuccess) return <span title={m.data?.message}><Status tone="gain">{ok}</Status></span>;
  if (m.isError) return <span title={m.error?.message}><Status tone="loss">Không thành công</Status></span>;
  return null;
}

/** The backfill runs in the background on the server: its state comes from the status poll. */
function BackfillResult({ starting }: { starting: boolean }) {
  const st = useBackfillStatus().data;
  if (starting || st?.status === "running")
    return <span className="inline-flex items-center gap-1 fx-caption"><Loader2 size={12} className="animate-spin" />Đang chạy nền…</span>;
  if (st?.status === "complete")
    return <span title={st.finished_at ? `Xong lúc ${new Date(st.finished_at).toLocaleString("vi-VN")}` : undefined}><Status tone="gain">Đã xong</Status></span>;
  if (st?.status === "failed")
    return <span title={st.error ?? undefined}><Status tone="loss">Không thành công</Status></span>;
  return null;
}

function DataActions() {
  const [confirm, setConfirm] = useState(false);
  const backfill = useTriggerBackfill();
  const backfillRunning = useBackfillStatus().data?.status === "running";
  const collect = useTriggerCollect();
  const compute = useTriggerComputeIndicators();

  const actions = [
    { key: "collect", Icon: RefreshCw, title: "Thu thập nến mới nhất", text: "Lấy ngay các nến vừa đóng thay vì chờ lịch chạy.", m: collect, ok: "Đã thu thập", run: () => collect.mutate() },
    { key: "compute", Icon: Calculator, title: "Tính lại chỉ báo", text: "Tính lại EMA, RSI, MACD, ATR từ nến đã lưu. Không đổi giá.", m: compute, ok: "Đã tính lại", run: () => compute.mutate() },
    { key: "backfill", Icon: Download, title: "Bổ sung dữ liệu lịch sử", text: "Tải lịch sử nến của 4 coin × 3 khung từ Binance. Chạy nền, có thể mất vài phút.", m: backfill, ok: "Đã xong", run: () => setConfirm(true), busy: backfillRunning },
  ];

  return (
    <>
      <Card label="Thao tác dữ liệu">
        <CardHead title="Thao tác dữ liệu">
          <span className="fx-caption inline-flex items-center gap-1.5"><ShieldCheck size={12} strokeWidth={S} />Chỉ đọc dữ liệu công khai, không đặt lệnh</span>
        </CardHead>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {actions.map((a) => (
            <div key={a.key} className="flex flex-col gap-3 rounded-[18px] p-5" style={{ background: "var(--fx-card-2)" }}>
              <div className="flex items-center gap-3">
                <span className="fx-row-icon dim"><a.Icon size={16} strokeWidth={S} /></span>
                <div className="text-[14px]">{a.title}</div>
              </div>
              <p className="text-[12px] leading-relaxed fx-muted-2">{a.text}</p>
              <div className="mt-auto flex flex-wrap items-center gap-3">
                <Button variant="outline" size="sm" onClick={a.run} disabled={a.m.isPending || ("busy" in a && a.busy)}>
                  {a.m.isPending ? <Loader2 size={14} className="animate-spin" /> : <a.Icon size={14} strokeWidth={S} />}Chạy
                </Button>
                {a.m === backfill ? <BackfillResult starting={backfill.isPending} /> : <Result m={a.m as typeof collect} ok={a.ok} />}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Bổ sung dữ liệu lịch sử?</DialogTitle>
            <DialogDescription>
              Hệ thống sẽ tải lịch sử nến của 4 coin × 3 khung nến từ API công khai của Binance. Việc này chạy nền trên
              máy chủ và có thể mất vài phút; trang sẽ tự cập nhật khi xong.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" size="sm" />}>Huỷ</DialogClose>
            <Button size="sm" onClick={() => { setConfirm(false); backfill.mutate(); }}>Bắt đầu</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
