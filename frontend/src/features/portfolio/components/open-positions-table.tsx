"use client";

import { DirectionChip } from "@/components/common/direction-chip";
import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, X } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { dayTime, money, price, toneClass } from "@/lib/num";
import { directionLabel, pairLabel } from "@/lib/trading-labels";
import { formatRelativeTime } from "@/lib/formatters";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import type { PaperTrade } from "@/types";
import { useCloseTrade, useOpenPositionMarks, useOpenPositions } from "../hooks/use-portfolio";
import { Card, CoinCell, Dash, Empty, Failed } from "./ui";

const S = ICON_STROKE;

export function OpenPositionsTable() {
  const q = useOpenPositions();
  const marks = useOpenPositionMarks();
  const closeTrade = useCloseTrade();
  const [confirm, setConfirm] = useState<PaperTrade | null>(null);
  const [closeError, setCloseError] = useState<string | null>(null);

  const trades = q.data?.trades ?? [];
  // Join the backend's mark-to-market figures by trade_uid (no arithmetic here).
  const markOf = useMemo(
    () => new Map((marks.data?.positions ?? []).map((m) => [m.trade_uid, m])),
    [marks.data],
  );

  function handleClose() {
    if (!confirm) return;
    setCloseError(null);
    closeTrade.mutate(
      { tradeUid: confirm.trade_uid, reason: "MANUAL" },
      {
        onSuccess: () => setConfirm(null),
        onError: (e) => setCloseError(e instanceof Error ? e.message : "Lỗi không xác định"),
      },
    );
  }

  return (
    <Card label="Vị thế đang mở">
      <div className="fx-card-head flex-wrap">
        <h2 className="fx-card-title lg">Vị thế đang mở</h2>
        <span className="fx-caption">
          {q.data ? `${trades.length} vị thế · ` : ""}cập nhật mỗi 15 giây · giờ UTC
        </span>
      </div>

      {q.isLoading ? (
        <div className="mt-4 space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[52px] w-full rounded-[12px]" />)}</div>
      ) : q.isError ? (
        <Failed what="danh sách vị thế" retry={() => q.refetch()} />
      ) : trades.length === 0 ? (
        <div className="mt-4">
          <Empty title="Chưa có vị thế nào đang mở"
            text="Khi chiến lược vào một lệnh giả lập (sau khi tín hiệu được duyệt), vị thế sẽ hiện ở đây cùng giá vào, dừng lỗ và chốt lời." />
        </div>
      ) : (
        <div className="overflow-x-auto" tabIndex={0}>
          <table className="fx-table">
            <thead>
              <tr>
                <th>Coin</th>
                <th>Hướng</th>
                <th className="num">Giá vào</th>
                <th className="num fx-hide-sm">Dừng lỗ</th>
                <th className="num fx-hide-sm">Chốt lời</th>
                <th className="num fx-hide-sm">Khối lượng</th>
                <th className="num">Lời/lỗ chưa chốt</th>
                <th className="fx-hide-sm">Thời gian mở</th>
                <th><span className="sr-only">Thao tác</span></th>
              </tr>
            </thead>
            <tbody>
              {trades.map((t) => {
                const m = markOf.get(t.trade_uid);
                const u = m?.unrealized_pnl ?? null;
                return (
                  <tr key={t.trade_uid}>
                    <td><CoinCell symbol={t.symbol} sub={m?.mark_price != null ? `Giá hiện tại ${price(m.mark_price)}` : undefined} /></td>
                    <td className="whitespace-nowrap">
                      <DirectionChip direction={t.direction} />
                    </td>
                    <td className="num">{price(t.actual_entry)}</td>
                    <td className="num fx-hide-sm c-loss">{t.stop_loss == null ? <Dash /> : price(t.stop_loss)}</td>
                    <td className="num fx-hide-sm c-gain">{t.take_profit == null ? <Dash /> : price(t.take_profit)}</td>
                    <td className="num fx-hide-sm">
                      <div>{money(t.quantity, { sign: false, d: 4 })}</div>
                      <div className="fx-caption">{money(t.notional_usdt, { sign: false })} USDT</div>
                    </td>
                    <td className={`num ${toneClass(u)}`}>
                      {marks.isLoading ? <Skeleton className="ml-auto h-[16px] w-[64px]" /> :
                        u == null ? <span className="fx-muted" title="Chưa có giá thị trường mới để tạm tính">—</span> : (
                          <span title="Tạm tính theo giá hiện tại, chưa trừ phí khi đóng lệnh">{money(u)} USDT</span>
                        )}
                    </td>
                    <td className="fx-hide-sm whitespace-nowrap">
                      <div className="num" style={{ textAlign: "left" }}>{dayTime(t.entry_time)}</div>
                      <div className="fx-caption">{formatRelativeTime(t.entry_time)}</div>
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-3 whitespace-nowrap">
                        <Link href={`/replay/${t.signal_uid}`} className="fx-link fx-muted-2">
                          Xem lại <ArrowRight size={13} strokeWidth={S} />
                        </Link>
                        <button type="button" className="fx-select" disabled={closeTrade.isPending}
                          onClick={() => { setCloseError(null); setConfirm(t); }}
                          aria-label={`Đóng vị thế ${pairLabel(t.symbol)}`}>
                          <X size={12} strokeWidth={S} />Đóng
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {marks.isError && (
            <div className="fx-caption mt-2">Không tải được giá hiện tại nên lời/lỗ chưa chốt tạm hiện “—”.</div>
          )}
        </div>
      )}

      <Dialog open={!!confirm} onOpenChange={(open) => { if (!open && !closeTrade.isPending) setConfirm(null); }}>
        <DialogContent className="sm:max-w-sm gap-3">
          <DialogHeader className="space-y-1">
            <DialogTitle className="text-[16px] font-medium">Đóng vị thế bằng tay?</DialogTitle>
            <DialogDescription className="text-[13px] fx-muted-2">
              Vị thế <strong>{pairLabel(confirm?.symbol)}</strong> ({directionLabel(confirm?.direction)}) sẽ được đóng
              ngay theo giá thị trường hiện tại. Đây là lệnh giả lập (PAPER), không dùng tiền thật. Không thể hoàn tác.
            </DialogDescription>
          </DialogHeader>
          {closeError && <div className="text-[13px] c-loss" role="alert">Không đóng được vị thế: {closeError}</div>}
          <DialogFooter className="gap-1.5">
            <DialogClose render={<Button variant="outline" size="sm" disabled={closeTrade.isPending} />}>Huỷ</DialogClose>
            <Button size="sm" onClick={handleClose} disabled={closeTrade.isPending}>
              {closeTrade.isPending ? "Đang đóng…" : "Xác nhận đóng"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
