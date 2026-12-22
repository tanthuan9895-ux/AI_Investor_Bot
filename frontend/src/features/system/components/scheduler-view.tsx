"use client";

import { Info } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { PageHeader } from "@/components/layout/page-header";
import { formatRelativeTime } from "@/lib/formatters";
import { dayTime } from "@/lib/num";
import { Card, CardHead, Failed, Meters, Rows } from "@/features/learning/components/ui";
import { useSchedulerJobs } from "../hooks/use-system";
import { GROUP_LABEL, JOB_STATE, jobRows, type JobGroup } from "../model";
import { Status } from "./bits";

const S = ICON_STROKE;
const GROUPS: JobGroup[] = ["data", "trading", "learning"];

const until = (iso: string | null) => {
  if (!iso) return null;
  const min = Math.round((new Date(iso).getTime() - Date.now()) / 60_000);
  if (min <= 0) return "sắp chạy";
  if (min < 60) return `sau ${min} phút`;
  if (min < 48 * 60) return `sau ${Math.round(min / 60)} giờ`;
  return `sau ${Math.round(min / 1440)} ngày`;
};

export function SchedulerView() {
  const q = useSchedulerJobs();
  const res = q.data;
  const runs = res ? jobRows(res) : [];
  const recorded = runs.filter((r) => r.run.state !== "unknown");
  const onTime = recorded.filter((r) => r.run.state === "ok").length;

  return (
    <>
      <PageHeader
        title="Lịch chạy"
        subtitle="Các tác vụ bot tự chạy: thu thập dữ liệu, quét tín hiệu, quản lý lệnh giả lập và học máy."
        actions={
          <Meters items={[
            { label: "Bộ lập lịch", value: res ? (res.scheduler_running ? "Đang chạy" : "Đã dừng") : "—", fill: res?.scheduler_running ? 100 : 0 },
            { label: "Đúng lịch", value: recorded.length ? `${onTime} / ${recorded.length}` : "—", fill: recorded.length ? (onTime / recorded.length) * 100 : 0,
              hint: "Chỉ tính các tác vụ đã có lần chạy được ghi nhận" },
          ]} />
        }
      />

      {q.isLoading ? <Card><Rows n={8} /></Card> : q.isError || !res ? (
        <Card><Failed what="lịch chạy" retry={() => q.refetch()} /></Card>
      ) : (
        GROUPS.map((g) => (
          <Card key={g} label={GROUP_LABEL[g]}>
            <CardHead title={GROUP_LABEL[g]} />
            <div className="overflow-x-auto" tabIndex={0}>
              <table className="fx-table">
                <thead>
                  <tr><th>Tác vụ</th><th className="fx-hide-sm">Lịch</th><th className="fx-hide-sm">Lần chạy gần nhất</th><th className="fx-hide-sm">Lần kế tiếp</th><th>Trạng thái</th></tr>
                </thead>
                <tbody>
                  {runs.filter((r) => r.job.group === g).map(({ job, run }) => {
                    const s = JOB_STATE[run.state];
                    return (
                      <tr key={job.id}>
                        <td>
                          <div>{job.title}</div>
                          {job.what && <div className="fx-caption">{job.what}</div>}
                          <div className="fx-caption fx-show-sm mt-1">{job.schedule} · {run.last ? formatRelativeTime(run.last) : "chưa ghi nhận"}</div>
                          {run.error && <div className="fx-caption mt-1" style={{ color: "var(--fx-loss)" }} title={run.error}>Lỗi: {run.error.length > 90 ? `${run.error.slice(0, 90)}…` : run.error}</div>}
                        </td>
                        <td className="whitespace-nowrap fx-muted-2 fx-hide-sm">{job.schedule}</td>
                        <td className="whitespace-nowrap fx-hide-sm">
                          {run.last ? <span title={`${dayTime(run.last)} UTC`}>{formatRelativeTime(run.last)}</span> : <span className="fx-muted">—</span>}
                        </td>
                        <td className="whitespace-nowrap fx-muted-2 fx-hide-sm">
                          {run.next ? <span title={`${dayTime(run.next)} UTC`}>{until(run.next)}</span> : "—"}
                        </td>
                        <td><Status tone={s.tone}>{s.label}</Status></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        ))
      )}

      <div className="flex items-start gap-2 px-1 fx-caption">
        <Info size={12} strokeWidth={S} className="mt-0.5 shrink-0" />
        <span>
          Lần chạy được lưu trong cơ sở dữ liệu nên vẫn giữ sau khi khởi động lại. “Chưa ghi nhận”: tác vụ chưa chạy xong lần nào kể từ khi bắt đầu ghi.
          “Trễ lịch”: lần chạy gần nhất đã quá lâu so với lịch. “Lỗi lần gần nhất”: lần chạy sau cùng báo lỗi. Nếu máy tắt, các tác vụ học bị lỡ sẽ tự chạy bù khi khởi động lại.
        </span>
      </div>
    </>
  );
}
