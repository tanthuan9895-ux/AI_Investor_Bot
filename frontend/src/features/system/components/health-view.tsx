"use client";

import { Activity, CalendarClock, Database, Lock, Radio, Server, ShieldCheck, Zap } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { PageHeader } from "@/components/layout/page-header";
import { formatRelativeTime } from "@/lib/formatters";
import { dayTime } from "@/lib/num";
import { strategyLong } from "@/lib/strategy-label";
import { coinBase } from "@/lib/trading-labels";
import { Card, CardHead, Failed, Meters, Rows } from "@/features/learning/components/ui";
import { useDataFreshness, useHealthCheck, useSchedulerJobs, useSystemStatus } from "../hooks/use-system";
import { JOB_STATE, TF_LABEL, jobRows } from "../model";
import { CheckRow, MoreLink, Status } from "./bits";

const S = ICON_STROKE;
const KEY_JOBS = ["strategy_scan", "auto_approval", "exit_check", "daily_learning"];
const TFS = ["1h", "4h", "1d"];

export function HealthView() {
  const health = useHealthCheck();
  const st = useSystemStatus();
  const fr = useDataFreshness();
  const jobs = useSchedulerJobs();
  const status = st.data;

  const apiOk = health.data ? health.data.api === "ok" : undefined;
  const dbOk = health.data ? health.data.database === "ok" || health.data.database === "healthy" : undefined;
  const schedOk = status?.scheduler_running;
  const dataOk = fr.data?.all_fresh;
  const known = [apiOk, dbOk, schedOk, dataOk].filter((x) => x !== undefined);
  const okCount = known.filter(Boolean).length;
  const series = fr.data?.details ?? [];
  const freshCount = series.filter((d) => d.is_fresh).length;

  const tone = (ok: boolean | undefined) => (ok === undefined ? "muted" : ok ? "gain" : "loss") as "muted" | "gain" | "loss";

  return (
    <>
      <PageHeader
        title="Tình trạng hệ thống"
        subtitle="Các dịch vụ của bot, dữ liệu thị trường và tác vụ tự động. Bot chỉ giao dịch giả lập (PAPER)."
        actions={
          <Meters items={[
            { label: "Dịch vụ ổn định", value: known.length ? `${okCount} / 4` : "—", fill: (okCount / 4) * 100 },
            { label: "Chuỗi dữ liệu mới", value: series.length ? `${freshCount} / ${series.length}` : "—", fill: series.length ? (freshCount / series.length) * 100 : 0 },
          ]} />
        }
      />

      <div className="fx-grid-top">
        <Card label="Dịch vụ">
          <CardHead title="Dịch vụ">
            <span className="fx-caption">Kiểm tra lúc {health.data ? `${dayTime(health.data.timestamp)} UTC` : "—"}</span>
          </CardHead>
          {health.isLoading && st.isLoading ? <Rows n={5} /> : health.isError && st.isError ? (
            <Failed what="tình trạng dịch vụ" retry={() => { health.refetch(); st.refetch(); }} />
          ) : (
            <div className="mt-2">
              <CheckRow icon={Server} label="Máy chủ API" detail="Phục vụ bảng điều khiển và các tác vụ"
                tone={tone(apiOk)} status={apiOk === undefined ? "—" : apiOk ? "Hoạt động" : "Không phản hồi"} />
              <CheckRow icon={Database} label="Cơ sở dữ liệu" detail="Nến, tín hiệu, lệnh giả lập, kết quả học"
                tone={tone(dbOk)} status={dbOk === undefined ? "—" : dbOk ? "Đã kết nối" : "Lỗi kết nối"} />
              <CheckRow icon={CalendarClock} label="Bộ lập lịch" detail="Chạy thu thập dữ liệu, quét tín hiệu và học máy"
                tone={tone(schedOk)} status={schedOk === undefined ? "—" : schedOk ? "Đang chạy" : "Đã dừng"} />
              <CheckRow icon={Radio} label="Dữ liệu thị trường"
                detail={status?.data.stale.length ? `Cũ: ${status.data.stale.join(", ")}` : "Binance, dữ liệu công khai"}
                tone={tone(dataOk)} status={dataOk === undefined ? "—" : dataOk ? "Mới" : "Có chuỗi cũ"} />
              <CheckRow icon={Zap} label="Tạo tín hiệu" detail="Chỉ được phép khi mọi chuỗi dữ liệu đều mới"
                tone={tone(fr.data?.signal_generation_allowed)}
                status={fr.data ? (fr.data.signal_generation_allowed ? "Được phép" : "Tạm chặn") : "—"} />
            </div>
          )}
        </Card>

        <Card label="Chế độ và chiến lược">
          <CardHead title="Chế độ an toàn">
            <span className="fx-chip warn">PAPER</span>
          </CardHead>
          <div className="mt-4 flex items-start gap-3">
            <span className="fx-row-icon dim"><Lock size={16} strokeWidth={S} /></span>
            <p className="text-[13px] leading-relaxed fx-muted-2">
              Bot chỉ giao dịch bằng vốn ảo trên giá thật của Binance. Không gửi lệnh thật, không có quyền rút tiền,
              và AI không tự đổi chiến lược. Kiểm tra mã nguồn nằm trong Cổng chất lượng.
            </p>
          </div>
          <div className="mt-4">
            <div className="fx-kv"><span>Chiến lược đang chạy</span><span className="text-right">{status?.strategy ? `v${status.strategy.version} · ${strategyLong(status.strategy.name)}` : "—"}</span></div>
            <div className="fx-kv"><span>Sổ vốn ảo bắt đầu</span><span className="num">{status?.strategy?.ledger_start ? `${dayTime(status.strategy.ledger_start)} UTC` : "—"}</span></div>
            <div className="fx-kv"><span>Phân tích gần nhất</span><span className="num">{status?.last_analysis ? formatRelativeTime(status.last_analysis) : "—"}</span></div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <MoreLink href="/strategy-lab/quality-gate">Cổng chất lượng</MoreLink>
            <MoreLink href="/system/settings">Cài đặt</MoreLink>
          </div>
        </Card>
      </div>

      <div className="fx-grid-bottom">
        <Card label="Tác vụ chính">
          <CardHead title="Tác vụ chính"><MoreLink href="/system/scheduler">Lịch chạy</MoreLink></CardHead>
          {jobs.isLoading ? <Rows n={4} /> : jobs.isError || !jobs.data ? <Failed what="lịch chạy" retry={() => jobs.refetch()} /> : (
            <div className="mt-2">
              {jobRows(jobs.data).filter((r) => KEY_JOBS.includes(r.job.id)).map(({ job: j, run: r }) => {
                const s = JOB_STATE[r.state];
                return (
                  <CheckRow key={j.id} icon={Activity} label={j.title} tone={s.tone} status={s.label}
                    detail={<>{j.schedule} · {r.last ? `lần gần nhất ${formatRelativeTime(r.last)}` : "chưa ghi nhận lần chạy"}</>} />
                );
              })}
            </div>
          )}
        </Card>

        <Card label="Dữ liệu theo coin">
          <CardHead title="Dữ liệu theo coin"><MoreLink href="/system/data-sources">Nguồn dữ liệu</MoreLink></CardHead>
          {fr.isLoading ? <Rows n={4} /> : fr.isError ? <Failed what="độ mới dữ liệu" retry={() => fr.refetch()} /> : (
            <div className="overflow-x-auto" tabIndex={0}>
              <table className="fx-table">
                <thead><tr><th>Coin</th>{TFS.map((t) => <th key={t}>Nến {TF_LABEL[t]}</th>)}</tr></thead>
                <tbody>
                  {Array.from(new Set(series.map((d) => d.symbol))).map((sym) => (
                    <tr key={sym}>
                      <td><span className="flex items-center gap-3"><span className="fx-coin-mark" style={{ width: 34, height: 34 }}>{coinBase(sym)}</span>{coinBase(sym)}/USDT</span></td>
                      {TFS.map((t) => {
                        const d = series.find((x) => x.symbol === sym && x.timeframe === t);
                        return <td key={t}>{d ? <Status tone={d.is_fresh ? "gain" : "loss"}>{d.is_fresh ? "Mới" : "Cũ"}</Status> : <span className="fx-muted">—</span>}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="mt-3 flex items-center gap-2 fx-caption"><ShieldCheck size={12} strokeWidth={S} />Nguồn: API công khai của Binance, không dùng khóa API.</div>
        </Card>
      </div>
    </>
  );
}
