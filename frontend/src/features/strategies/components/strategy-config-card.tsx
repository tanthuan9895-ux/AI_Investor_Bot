"use client";

import type { ReactNode } from "react";
import { CircleCheck, Lock } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { dayTime, money, pct } from "@/lib/num";
import { strategyLong } from "@/lib/strategy-label";
import { Skeleton } from "@/components/ui/skeleton";
import type { StrategyConfigWithRules } from "../api/strategy-api";
import { useStrategyConfig } from "../hooks/use-strategies";
import { shortRuleText } from "../lib/labels";
import { Card, Failed } from "./fx-bits";

const S = ICON_STROKE;

type Row = [label: string, value: ReactNode, hint?: string];

function KvCard({ title, note, rows }: { title: string; note?: string; rows: Row[] }) {
  return (
    <Card label={title}>
      <div className="fx-card-head" style={{ minHeight: 0 }}>
        <h2 className="fx-card-title">{title}</h2>
      </div>
      {note && <p className="fx-caption mt-2 leading-relaxed">{note}</p>}
      <div className="mt-3">
        {rows.map(([k, v, hint]) => (
          <div key={k} className="fx-kv" title={hint}>
            <span>{k}</span>
            <span className="text-right num">{v}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

const usd = (v: number | null | undefined) => (v == null ? "—" : `${money(v, { sign: false, d: 0 })} USDT`);
const pc = (v: number | null | undefined, d = 2) => (v == null ? "—" : pct(v, { d }));
const n1 = (v: number | null | undefined) => (v == null ? "—" : money(v, { sign: false, d: 0 }));

function groups(c: StrategyConfigWithRules): { title: string; note?: string; rows: Row[] }[] {
  const sma = c.strategy_type === "SMA_TREND";
  const smaLen = c.sma_length ?? null;
  const short = sma && !!c.allow_short && !!c.short_module;
  const rs1 = short ? shortRuleText(c.short_rules) : null;

  const risk: Row[] = [
    ["Vốn ảo ban đầu", usd(c.paper_equity)],
    sma
      ? ["Cỡ vị thế", c.vol_target_pct == null ? "—" : `Mục tiêu biến động ${pc(c.vol_target_pct, 0)}/năm`,
        "Cỡ lệnh = min(tối đa mỗi vị thế, mục tiêu biến động / độ biến động 30 ngày của coin)"]
      : ["Rủi ro mỗi lệnh", pc(c.risk_per_trade_pct)],
    ["Tối đa mỗi vị thế", c.max_position_pct == null ? "Không giới hạn" : `${pc(c.max_position_pct, 0)} vốn`],
    ["Số vị thế mở tối đa", n1(c.max_concurrent_positions)],
  ];

  const entry: Row[] = sma
    ? [
      ["Khung thời gian", "Nến ngày, chốt lúc 00:00 UTC"],
      ["Long", smaLen == null ? "—" : `Giá đóng cửa ngày trên SMA${smaLen}`],
      ["Short giả định", !short ? "Không dùng" : rs1 ? rs1.entry : "—", rs1?.entryDetail],
      ["Mỗi coin", "Một vị thế; Long và Short không cùng lúc"],
    ]
    : [
      ["Loại chiến lược", c.strategy_type ?? "PULLBACK"],
      ["Tỉ lệ lời/rủi ro tối thiểu", c.min_reward_risk_ratio == null ? "—" : `${money(c.min_reward_risk_ratio, { sign: false, d: 1 })} : 1`],
      ["Cho phép Short", c.allow_short ? "Có" : "Không"],
    ];

  const exit: Row[] = sma
    ? [
      ["Long", smaLen == null ? "—" : `Giá đóng cửa ngày ≤ SMA${smaLen}`],
      ["Cắt lỗ / chốt lời cố định cho Long", "Không có"],
      ...(short ? [
        ["Short giả định: cắt lỗ", rs1?.stop ?? "—"] as Row,
        ["Short giả định: chốt lời", rs1?.target ?? "—"] as Row,
        ["Short giả định: đóng sớm", rs1?.early ?? "—"] as Row,
      ] : []),
    ]
    : [["Thoát lệnh", "Theo cắt lỗ / chốt lời của kế hoạch lệnh"]];

  const costs: Row[] = [
    ["Phí maker", pc(c.maker_fee_pct)],
    ["Phí taker", pc(c.taker_fee_pct)],
    ["Trượt giá giả định", pc(c.slippage_pct)],
  ];

  const w = c.score_weights;
  const t = c.score_thresholds;
  const score: Row[] = [
    ["Loại bỏ khi điểm dưới", n1(t?.reject_below)],
    ["Chỉ theo dõi khi điểm dưới", n1(t?.watchlist_below)],
    ["Đề xuất mạnh khi điểm trên", n1(t?.strong_above)],
    ["Trọng số xu hướng / nhịp hồi", `${n1(w?.trend)} / ${n1(w?.pullback)}`],
    ["Trọng số động lượng / khối lượng", `${n1(w?.momentum)} / ${n1(w?.volume)}`],
    ["Trọng số lời/rủi ro", n1(w?.rr)],
  ];

  return [
    { title: "Rủi ro và vốn", rows: risk },
    { title: "Điều kiện vào lệnh", rows: entry, note: sma ? "Quyết định trên nến ngày đã đóng; không dùng dữ liệu nến chưa đóng." : undefined },
    { title: "Điều kiện thoát lệnh", rows: exit, note: short ? "Luật Short đọc thẳng từ mã chiến lược qua API, chỉ để xem." : undefined },
    { title: "Chi phí giả định", rows: costs, note: "Dùng để trừ phí khi tính lời/lỗ ròng của lệnh giả lập và backtest." },
    { title: "Ngưỡng điểm tín hiệu", rows: score,
      note: sma ? "Chỉ áp dụng cho chiến lược chấm điểm (PULLBACK). Chiến lược SMA50 hiện tại không dùng các ngưỡng này." : undefined },
  ];
}

/** Active strategy configuration as readable key-value cards. Read only: the owner changes the active strategy. */
export function StrategyConfigCard() {
  const { data: c, isLoading, isError, refetch } = useStrategyConfig();

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-[150px] w-full rounded-[24px]" />
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-[220px] w-full rounded-[24px]" />)}
        </div>
      </div>
    );
  }
  if (isError || !c) return <Card><Failed what="cấu hình chiến lược" retry={() => refetch()} /></Card>;

  return (
    <div className="flex flex-col gap-6">
      <Card label="Phiên bản đang chạy">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="fx-label">Phiên bản đang chạy</div>
            <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="fx-hero num" style={{ marginTop: 0 }}>v{c.version}</span>
              <span className="text-[18px]">{strategyLong(c.name)}</span>
            </div>
            <div className="fx-caption mt-2">Tên gốc: {c.name} · tạo lúc {dayTime(c.created_at)} UTC</div>
          </div>
          <div className="flex flex-wrap gap-2">
            {c.is_active
              ? <span className="fx-chip gain"><CircleCheck size={13} strokeWidth={S} />Đang chạy</span>
              : <span className="fx-chip warn">Không hoạt động</span>}
            <span className="fx-chip warn">PAPER</span>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-2 fx-caption">
          <Lock size={12} strokeWidth={S} />Chỉ chủ sở hữu được đổi chiến lược đang chạy. Trang này chỉ để xem.
        </div>
      </Card>
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {groups(c).map((g) => <KvCard key={g.title} {...g} />)}
      </div>
    </div>
  );
}
