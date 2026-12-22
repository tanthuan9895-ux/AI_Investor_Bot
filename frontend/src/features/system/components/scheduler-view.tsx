"use client";

import { Info } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { PageHeader } from "@/components/layout/page-header";
import { formatRelativeTime } from "@/lib/formatters";
import { dayTime } from "@/lib/num";
import { Card, CardHead, Failed, Meters, Rows } from "@/features/learning/components/ui";
import { useSystemStatus } from "../hooks/use-system";
import { GROUP_LABEL, JOBS, JOB_STATE, jobRun, type JobGroup, type SystemStatusFull } from "../model";
import { Status } from "./bits";

const S = ICON_STROKE;
const GROUPS: JobGroup[] = ["data", "trading", "learning"];

export function SchedulerView() {
  const st = useSystemStatus();
  const status = st.data as SystemStatusFull | undefined;
  const runs = JOBS.map((j) => ({ job: j, run: jobRun(j, status) }));
  const recorded = runs.filter((r) => r.run.state !== "unknown");
  const onTime = recorded.filter((r) => r.run.state === "ok").length;

  return (
    <>
      <PageHeader
        title="Lịch chạy"
        subtitle="Các tác vụ bot tự chạy: thu thập dữ liệu, quét tín hiệu, quản lý lệnh giả lập và học máy."
        actions={
          <Meters items={[
            { label: "Bộ lập lịch", value: status ? (status.scheduler_running ? "Đang chạy" : "Đã dừng") : "—", fill: status?.scheduler_running ? 100 : 0 },
            { label: "Đúng lịch", value: recorded.length ? `${onTime} / ${recorded.length}` : "—", fill: recorded.length ? (onTime / recorded.length) * 100 : 0,
              hint: "Chỉ tính các tác vụ đã báo lần chạy gần nhất" },
          ]} />
        }
      />

      {st.isLoading ? <Card><Rows n={8} /></Card> : st.isError ? (
        <Card><Failed what="lịch chạy" retry={() => st.refetch()} /></Card>
      ) : (
        GROUPS.map((g) => (
          <Card key={g} label={GROUP_LABEL[g]}>
            <CardHead title={GROUP_LABEL[g]} />
            <div className="overflow-x-auto" tabIndex={0}>
              <table className="fx-table">
                <thead>
                  <tr><th>Tác vụ</th><th className="fx-hide-sm">Lịch</th><th className="fx-hide-sm">Lần chạy gần nhất</th><th>Trạng thái</th></tr>
                </thead>
                <tbody>
                  {runs.filter((r) => r.job.group === g).map(({ job, run }) => {
                    const s = JOB_STATE[run.state];
                    return (
                      <tr key={job.id}>
                        <td>
                          <div>{job.title}</div>
                          <div className="fx-caption">{job.what}</div>
                          <div className="fx-caption fx-show-sm mt-1">{job.schedule} · {run.last ? formatRelativeTime(run.last) : "chưa ghi nhận"}</div>
                        </td>
                        <td className="whitespace-nowrap fx-muted-2 fx-hide-sm">{job.schedule}</td>
                        <td className="whitespace-nowrap fx-hide-sm">
                          {run.last ? <span title={`${dayTime(run.last)} UTC`}>{formatRelativeTime(run.last)}</span> : <span className="fx-muted">—</span>}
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
          “Chưa ghi nhận”: backend chưa báo lần chạy của tác vụ này (với tác vụ định kỳ, mốc này chỉ được giữ từ lần khởi động lại gần nhất).
          “Trễ lịch”: lần chạy gần nhất đã quá lâu so với lịch. Nếu máy tắt, các tác vụ học bị lỡ sẽ tự chạy bù khi khởi động lại.
        </span>
      </div>
    </>
  );
}
