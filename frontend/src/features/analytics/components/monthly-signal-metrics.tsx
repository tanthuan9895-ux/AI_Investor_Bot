"use client";

import { Info } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardHead, Failed } from "@/features/learning/components/ui";
import type { MonthlySummary } from "@/types";

/** Signal counts of the month. Signals are not trades: only executed signals become trades. */
export function MonthlySignalMetrics({ data, loading, error, retry }: {
  data: MonthlySummary | undefined; loading: boolean; error: boolean; retry: () => void;
}) {
  const items: { label: string; hint: string; value: number | undefined }[] = [
    { label: "Đã tạo", hint: "Tín hiệu chiến lược tạo ra trong tháng", value: data?.signals_generated },
    { label: "Được duyệt", hint: "Tín hiệu qua kiểm tra rủi ro và được duyệt vào lệnh", value: data?.signals_approved },
    { label: "Bị từ chối", hint: "Tín hiệu bị kiểm tra rủi ro hoặc quy tắc chiến lược loại", value: data?.signals_rejected },
    { label: "Theo dõi", hint: "Tín hiệu chưa đủ điều kiện, chỉ đưa vào danh sách theo dõi", value: data?.signals_watchlist },
    { label: "Hết hạn", hint: "Tín hiệu hết hiệu lực trước khi được xử lý", value: data?.signals_expired },
  ];
  return (
    <Card label="Tín hiệu trong tháng">
      <CardHead title="Tín hiệu trong tháng">
        <span className="fx-caption">Tín hiệu không phải lệnh: chỉ tín hiệu được thực thi mới thành lệnh</span>
      </CardHead>
      {error ? <Failed what="số liệu tín hiệu" retry={retry} /> : (
        <div className="fx-strip mt-4">
          {items.map((it) => (
            <div key={it.label}>
              <div className="fx-metric-label">{it.label}<Hint text={it.hint} /></div>
              {loading ? <Skeleton className="mt-3 h-[30px] w-[60px]" /> :
                <div className="fx-metric-value num">{it.value ?? <span className="fx-muted">—</span>}</div>}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function Hint({ text }: { text: string }) {
  return <span title={text} className="fx-muted inline-flex"><Info size={13} strokeWidth={ICON_STROKE} /></span>;
}
