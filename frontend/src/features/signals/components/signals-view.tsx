"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Check, Clock, Inbox, X } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRelativeTime } from "@/lib/formatters";
import { money, price, rMultiple } from "@/lib/num";
import { isProposal, reasonLabel } from "@/lib/trading-labels";
import type { Signal } from "@/types";
import { usePendingSignals, useSignalHistory } from "../hooks/use-signals";
import { ApprovalDialog } from "./approval-dialog";
import { RejectDialog } from "./reject-dialog";
import { CoinCell, DirectionChip, ScoreCell, SignalLinks, StatusBadge } from "./signal-ui";

const S = ICON_STROKE;
const COINS = ["ALL", "BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"] as const;
const DIRS = [["ALL", "Tất cả"], ["LONG", "Long"], ["SHORT", "Short giả định"]] as const;
const KINDS = [["ALL", "Tất cả"], ["PROPOSAL", "Đề xuất vào lệnh"], ["NO_TRADE", "Không vào lệnh"]] as const;

function Failed({ what, retry }: { what: string; retry: () => void }) {
  return (
    <div className="fx-card flex flex-col items-start gap-2 text-[13px]">
      <span className="inline-flex items-center gap-2 c-loss"><AlertTriangle size={14} strokeWidth={S} />Không tải được {what}</span>
      <button type="button" className="fx-select" onClick={retry}>Thử lại</button>
    </div>
  );
}

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="fx-card flex min-h-[220px] flex-col items-center justify-center gap-2 text-center">
      <span className="fx-row-icon dim"><Inbox size={16} strokeWidth={S} /></span>
      <div className="text-[15px]">{title}</div>
      <div className="max-w-[460px] text-[13px] leading-relaxed fx-muted">{text}</div>
    </div>
  );
}

/* ---------- pending proposals ---------- */

function ProposalCard({ s, onApprove, onReject }: { s: Signal; onApprove: () => void; onReject: () => void }) {
  const rows: [string, string, string?][] = [
    ["Giá vào dự kiến", price(s.entry_price)],
    ["Dừng lỗ", price(s.stop_loss)],
    ["Chốt lời", price(s.take_profit)],
    ["Lời/lỗ dự kiến", s.planned_rr > 0 ? rMultiple(s.planned_rr) : "—"],
    ["Giá trị lệnh", `${money(s.position_size_usdt, { sign: false })} USDT`],
    ["Rủi ro tối đa", `${money(s.risk_usdt, { sign: false })} USDT`, "c-loss"],
  ];
  return (
    <section className="fx-card flex flex-col gap-4" aria-label={`Đề xuất ${s.symbol}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CoinCell symbol={s.symbol} href={`/signals/${s.signal_uid}`} />
        <div className="flex items-center gap-2">
          <DirectionChip direction={s.direction} />
          <StatusBadge status={s.status} size="sm" />
        </div>
      </div>
      <div className="flex items-center justify-between text-[13px]">
        <span className="fx-muted-2">Điểm chiến lược</span>
        <ScoreCell score={s.score_total ?? s.score} />
      </div>
      <div className="rounded-[16px] bg-surface-2 px-4 py-1">
        {rows.map(([k, v, cls]) => (
          <div key={k} className="fx-kv"><span>{k}</span><span className={`num ${cls ?? ""}`}>{v}</span></div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="fx-caption inline-flex items-center gap-1.5">
          <Clock size={12} strokeWidth={S} />
          Tạo {formatRelativeTime(s.created_at)}{s.expires_at && <> · hết hạn {formatRelativeTime(s.expires_at)}</>}
        </span>
        <div className="flex gap-2">
          <Button variant="destructive" size="sm" onClick={onReject}><X />Bỏ qua</Button>
          <Button size="sm" onClick={onApprove}><Check />Duyệt</Button>
        </div>
      </div>
    </section>
  );
}

function PendingTab() {
  const q = usePendingSignals();
  const [sel, setSel] = useState<Signal | null>(null);
  const [mode, setMode] = useState<"approve" | "reject" | null>(null);
  const list = (q.data?.signals ?? []).filter((s) => s.approval_status === "PENDING" && isProposal(s.status));

  if (q.isLoading) return <div className="grid gap-6 md:grid-cols-2"><Skeleton className="h-[360px] rounded-[24px]" /><Skeleton className="h-[360px] rounded-[24px]" /></div>;
  if (q.isError) return <Failed what="tín hiệu chờ duyệt" retry={() => q.refetch()} />;
  if (list.length === 0) {
    return (
      <Empty title="Không có tín hiệu nào chờ duyệt"
        text="Tín hiệu giả lập đang được tự động duyệt theo cài đặt của bạn. Đề xuất nào cần bạn quyết định sẽ hiện ở đây, kèm giá vào, dừng lỗ, chốt lời và mức rủi ro." />
    );
  }
  return (
    <>
      <div className="grid gap-6 md:grid-cols-2">
        {list.map((s) => (
          <ProposalCard key={s.signal_uid} s={s}
            onApprove={() => { setSel(s); setMode("approve"); }}
            onReject={() => { setSel(s); setMode("reject"); }} />
        ))}
      </div>
      {sel && (
        <>
          <ApprovalDialog signal={sel} open={mode === "approve"} onOpenChange={(o) => !o && setMode(null)} onSuccess={() => q.refetch()} />
          <RejectDialog signal={sel} open={mode === "reject"} onOpenChange={(o) => !o && setMode(null)} onSuccess={() => q.refetch()} />
        </>
      )}
    </>
  );
}

/* ---------- all signals ---------- */

function Seg<T extends string>({ value, options, onChange, label }: {
  value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string;
}) {
  return (
    <div className="fx-seg sm" role="tablist" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={v} type="button" role="tab" aria-selected={value === v} data-active={value === v} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  );
}

function HistoryTab() {
  const [coin, setCoin] = useState<(typeof COINS)[number]>("ALL");
  const [dir, setDir] = useState<(typeof DIRS)[number][0]>("ALL");
  const [kind, setKind] = useState<(typeof KINDS)[number][0]>("ALL");
  const q = useSignalHistory(coin === "ALL" ? undefined : coin, 100);

  const rows = useMemo(() => (q.data?.signals ?? []).filter((s) => {
    if (dir !== "ALL" && s.direction !== dir) return false;
    if (kind === "PROPOSAL" && !isProposal(s.status)) return false;
    if (kind === "NO_TRADE" && isProposal(s.status)) return false;
    return true;
  }), [q.data, dir, kind]);

  return (
    <section className="fx-card" aria-label="Tất cả tín hiệu">
      <div className="flex flex-wrap items-center gap-3">
        <Seg label="Coin" value={coin} onChange={setCoin}
          options={COINS.map((c) => [c, c === "ALL" ? "Tất cả coin" : c.replace("USDT", "")] as const)} />
        <Seg label="Hướng" value={dir} onChange={setDir} options={DIRS} />
        <Seg label="Phân loại" value={kind} onChange={setKind} options={KINDS} />
        <span className="fx-caption ml-auto">{q.data ? `${rows.length} tín hiệu gần nhất` : ""}</span>
      </div>

      {q.isLoading ? (
        <div className="mt-5 space-y-3">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[44px] w-full rounded-[12px]" />)}</div>
      ) : q.isError ? (
        <div className="mt-4"><Failed what="danh sách tín hiệu" retry={() => q.refetch()} /></div>
      ) : rows.length === 0 ? (
        <div className="py-12 text-center text-[13px] fx-muted">Không có tín hiệu nào khớp bộ lọc</div>
      ) : (
        <div className="mt-2 overflow-x-auto" tabIndex={0}>
          <table className="fx-table">
            <thead>
              <tr>
                <th>Coin</th><th>Hướng</th><th className="fx-hide-sm">Điểm</th><th>Phân loại</th>
                <th className="num fx-hide-sm">Giá vào</th><th className="num fx-hide-sm">Lời/lỗ dự kiến</th>
                <th>Quyết định</th><th className="fx-hide-sm">Thời gian</th><th aria-label="Thao tác" />
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.signal_uid}>
                  <td><CoinCell symbol={s.symbol} href={`/signals/${s.signal_uid}`} /></td>
                  <td><DirectionChip direction={s.direction} /></td>
                  <td className="fx-hide-sm"><ScoreCell score={s.score ?? s.score_total} /></td>
                  <td><StatusBadge status={s.status} size="sm" /></td>
                  <td className="num fx-hide-sm">{price(s.entry_price)}</td>
                  <td className="num fx-hide-sm">{s.planned_rr > 0 ? rMultiple(s.planned_rr) : "—"}</td>
                  <td>
                    <StatusBadge status={s.approval_status} size="sm" />
                    {s.rejection_reason && (
                      <div className="mt-1 max-w-[260px] text-[12px] leading-snug fx-muted" title={s.rejection_reason}>
                        {reasonLabel(s.rejection_reason, s.rejection_code)}
                      </div>
                    )}
                  </td>
                  <td className="fx-hide-sm whitespace-nowrap fx-muted-2">{formatRelativeTime(s.created_at)}</td>
                  <td className="num"><SignalLinks uid={s.signal_uid} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/* ---------- page ---------- */

export function SignalsView() {
  const params = useSearchParams();
  const router = useRouter();
  const pending = usePendingSignals();
  const nPending = (pending.data?.signals ?? []).filter((s) => s.approval_status === "PENDING" && isProposal(s.status)).length;
  const tab = params.get("tab") === "pending" ? "pending" : "all";
  const go = (t: "pending" | "all") => router.replace(t === "pending" ? "/signals?tab=pending" : "/signals", { scroll: false });

  return (
    <>
      <PageHeader
        title="Tín hiệu"
        subtitle="Tín hiệu là đề xuất của chiến lược. Nó chỉ thành lệnh khi được duyệt và qua kiểm tra rủi ro."
        actions={
          <div className="fx-seg" role="tablist" aria-label="Chế độ xem">
            <button type="button" role="tab" aria-selected={tab === "all"} data-active={tab === "all"} onClick={() => go("all")}>Tất cả tín hiệu</button>
            <button type="button" role="tab" aria-selected={tab === "pending"} data-active={tab === "pending"} onClick={() => go("pending")}>
              Chờ duyệt{nPending > 0 && <span className="fx-chip warn ml-2 h-[20px] px-2">{nPending}</span>}
            </button>
          </div>
        }
      />
      {tab === "pending" ? <PendingTab /> : <HistoryTab />}
    </>
  );
}
