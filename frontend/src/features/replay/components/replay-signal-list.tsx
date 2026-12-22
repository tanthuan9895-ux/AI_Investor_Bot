"use client";

import { DirectionChip } from "@/components/common/direction-chip";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, CircleCheck, CircleDashed } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { dayTime, money } from "@/lib/num";
import { coinBase, pairLabel } from "@/lib/trading-labels";
import { StatusBadge } from "@/components/common/status-badge";
import type { ReplaySignalListItem } from "@/types/replay";
import { badgeStatus } from "../lib/describe";

const S = ICON_STROKE;

function TradeResult({ sig }: { sig: ReplaySignalListItem }) {
  return sig.has_trade ? (
    <span className="fx-status c-gain"><CircleCheck size={14} strokeWidth={S} />Đã vào lệnh</span>
  ) : (
    <span className="fx-status fx-muted-2" title={sig.has_outcome ? "Có kết quả giả định: nếu đã vào lệnh thì ra sao" : undefined}>
      <CircleDashed size={14} strokeWidth={S} />Không vào lệnh
      {sig.has_outcome && <span className="fx-caption">· có kết quả giả định</span>}
    </span>
  );
}

/** Signals that can be replayed; each row opens the step-by-step explanation. */
export function ReplaySignalList({ signals }: { signals: ReplaySignalListItem[] }) {
  const router = useRouter();
  return (
    <div className="overflow-x-auto" tabIndex={0}>
      <table className="fx-table">
        <thead>
          <tr>
            <th>Coin</th>
            <th>Hướng</th>
            <th>Phân loại</th>
            <th className="fx-hide-sm">Duyệt</th>
            <th className="num">Điểm</th>
            <th>Kết quả</th>
            <th className="fx-hide-sm">Thời gian (UTC)</th>
            <th aria-label="Mở" />
          </tr>
        </thead>
        <tbody>
          {signals.map((sig) => {
            const href = `/replay/${sig.signal_uid}`;
            return (
              <tr key={sig.signal_uid} className="cursor-pointer hover:bg-white/[0.02]" onClick={() => router.push(href)}>
                <td>
                  <Link href={href} className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                    <span className="fx-coin-mark">{coinBase(sig.symbol)}</span>
                    <span>
                      <span className="block whitespace-nowrap">{pairLabel(sig.symbol)}</span>
                      <span className="fx-caption fx-show-sm whitespace-nowrap">{dayTime(sig.created_at)}</span>
                    </span>
                  </Link>
                </td>
                <td className="whitespace-nowrap"><DirectionChip direction={sig.direction} /></td>
                <td><StatusBadge status={badgeStatus(sig.status)} size="sm" /></td>
                <td className="fx-hide-sm"><StatusBadge status={sig.approval_status} size="sm" /></td>
                <td className="num">{sig.score == null ? <span className="fx-muted">—</span> : money(sig.score, { sign: false, d: 0 })}</td>
                <td><TradeResult sig={sig} /></td>
                <td className="fx-hide-sm num fx-muted-2 whitespace-nowrap">{dayTime(sig.created_at)}</td>
                <td className="num fx-muted"><ChevronRight size={16} strokeWidth={S} aria-hidden="true" /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
