"use client";

import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, Empty, Failed } from "@/features/replay/components/parts";
import { ReplaySignalList } from "@/features/replay/components/replay-signal-list";
import { useReplayableSignals } from "@/features/replay/hooks/use-replay";

const LIMIT = 50;
const COINS = [
  { id: "", label: "Tất cả" },
  { id: "BTCUSDT", label: "BTC" },
  { id: "ETHUSDT", label: "ETH" },
  { id: "SOLUSDT", label: "SOL" },
  { id: "BNBUSDT", label: "BNB" },
];

/** Xem lại quyết định: pick a signal to see, step by step, why the bot did or did not trade. */
export default function ReplayPage() {
  const [coin, setCoin] = useState("");
  const q = useReplayableSignals(coin || undefined, LIMIT);
  const signals = q.data?.signals ?? [];
  const traded = signals.filter((s) => s.has_trade).length;
  const coinLabel = COINS.find((c) => c.id === coin)?.label;

  return (
    <>
      <PageHeader
        title="Xem lại quyết định"
        subtitle="Dựng lại từng bước vì sao bot vào lệnh hoặc không vào lệnh · giao dịch giấy (PAPER) · giờ UTC"
        actions={
          <div className="fx-seg" role="tablist" aria-label="Lọc theo coin">
            {COINS.map((c) => (
              <button key={c.label} type="button" role="tab" aria-selected={coin === c.id} data-active={coin === c.id}
                onClick={() => setCoin(c.id)}>{c.label}</button>
            ))}
          </div>
        }
      />

      <Card label="Tín hiệu để xem lại">
        <div className="fx-card-head flex-wrap">
          <h2 className="fx-card-title lg">Tín hiệu gần đây</h2>
          {!q.isLoading && !q.isError && signals.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <span className="fx-chip gain">{traded} đã vào lệnh</span>
              <span className="fx-chip">{signals.length - traded} không vào lệnh</span>
            </div>
          )}
        </div>
        <p className="fx-caption mt-1">
          Tín hiệu không phải là lệnh: bot chỉ vào lệnh giả lập khi tín hiệu đủ điều kiện và được duyệt.
          Hiển thị tối đa {LIMIT} tín hiệu mới nhất. Bấm vào một dòng để xem chi tiết.
        </p>

        {q.isLoading ? (
          <div className="mt-4 space-y-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[48px] w-full rounded-[12px]" />)}</div>
        ) : q.isError ? (
          <Failed what="danh sách tín hiệu" retry={() => q.refetch()} />
        ) : signals.length === 0 ? (
          <div className="mt-4">
            <Empty
              title={coin ? `Chưa có tín hiệu nào cho ${coinLabel}` : "Chưa có tín hiệu nào"}
              text={coin ? "Thử chọn coin khác hoặc xem tất cả." : "Tín hiệu sẽ xuất hiện ở đây sau khi chiến lược quét thị trường lần đầu."}
            />
          </div>
        ) : (
          <ReplaySignalList signals={signals} />
        )}
      </Card>
    </>
  );
}
