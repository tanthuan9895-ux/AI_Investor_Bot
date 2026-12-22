"use client";

import Link from "next/link";
import { Eye, History } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { StatusBadge } from "@/components/common/status-badge";
import { coinBase, pairLabel } from "@/lib/trading-labels";

const S = ICON_STROKE;

/** Coin lettermark + "BTC/USDT". */
export function CoinCell({ symbol, href }: { symbol: string; href?: string }) {
  const body = (
    <span className="inline-flex items-center gap-3">
      <span className="fx-coin-mark" style={{ width: 32, height: 32, fontSize: 10 }}>{coinBase(symbol)}</span>
      <span>{pairLabel(symbol)}</span>
    </span>
  );
  return href ? <Link href={href} className="hover:opacity-90">{body}</Link> : body;
}

export { DirectionChip } from "@/components/common/direction-chip";

/** Score 0–100 with a thin bar; thresholds come from the strategy (60 = đề xuất, 80 = mạnh). */
export function ScoreCell({ score }: { score: number | null | undefined }) {
  if (score == null) return <span className="fx-muted">—</span>;
  const w = Math.max(0, Math.min(100, score));
  return (
    <span className="inline-flex items-center gap-2" title={`Điểm ${score.toFixed(1)} / 100`}>
      <span className="num">{Math.round(score)}</span>
      <span className="h-[4px] w-[44px] overflow-hidden rounded-full bg-[rgba(255,255,255,0.12)]" aria-hidden>
        <span className="block h-full rounded-full bg-fg" style={{ width: `${w}%` }} />
      </span>
    </span>
  );
}

export function SignalLinks({ uid }: { uid: string }) {
  return (
    <span className="inline-flex gap-1.5">
      <Link href={`/signals/${uid}`} className="fx-icon-btn" aria-label="Chi tiết tín hiệu" title="Chi tiết">
        <Eye size={15} strokeWidth={S} />
      </Link>
      <Link href={`/replay/${uid}`} className="fx-icon-btn" aria-label="Xem lại quyết định" title="Xem lại quyết định">
        <History size={15} strokeWidth={S} />
      </Link>
    </span>
  );
}

export { StatusBadge };
