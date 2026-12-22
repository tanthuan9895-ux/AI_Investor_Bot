/**
 * System pages: scheduler job table (mirrors src/app/scheduler/data_scheduler.py), event groups
 * for the audit log, and small display helpers. No trading metric is computed here.
 */

export type JobGroup = "data" | "trading" | "learning";

export interface Job {
  id: string;
  group: JobGroup;
  title: string;
  what: string;
  /** plain-language schedule */
  schedule: string;
  /** interval in minutes (interval jobs) */
  everyMin?: number;
  /** longest normal gap between two runs, in hours (cron jobs) */
  periodH?: number;
}

/** Vietnamese descriptions of the backend jobs. The job list, cadence and run times come from
 *  GET /api/system/jobs; a job missing here still shows, under its backend name. */
export const JOBS: Job[] = [
  { id: "collect_1h", group: "data", title: "Thu thập nến 1 giờ", what: "Lấy nến mới từ Binance (dữ liệu công khai) và tính chỉ báo", schedule: "Mỗi 5 phút", everyMin: 5 },
  { id: "collect_4h", group: "data", title: "Thu thập nến 4 giờ", what: "Lấy nến mới và tính chỉ báo", schedule: "Mỗi 15 phút", everyMin: 15 },
  { id: "collect_1d", group: "data", title: "Thu thập nến ngày", what: "Lấy nến mới và tính chỉ báo", schedule: "Mỗi giờ", everyMin: 60 },
  { id: "cost_snapshots", group: "data", title: "Chụp sổ lệnh", what: "Ghi độ sâu sổ lệnh để ước tính trượt giá", schedule: "Mỗi 5 phút", everyMin: 5 },
  { id: "funding_sync", group: "data", title: "Đồng bộ funding", what: "Phí funding hợp đồng USD-M (dùng cho lệnh Short giả định)", schedule: "Mỗi 15 phút", everyMin: 15 },
  { id: "strategy_scan", group: "trading", title: "Quét tín hiệu", what: "Chạy chiến lược đang dùng trên 4 coin", schedule: "Mỗi 10 phút", everyMin: 10 },
  { id: "auto_approval", group: "trading", title: "Tự duyệt tín hiệu giả lập", what: "Duyệt các tín hiệu PAPER vượt mọi kiểm tra rủi ro", schedule: "Mỗi 5 phút", everyMin: 5 },
  { id: "exit_check", group: "trading", title: "Kiểm tra thoát lệnh", what: "Đóng vị thế giả lập khi chạm dừng lỗ, chốt lời hoặc hết thời gian", schedule: "Mỗi 5 phút", everyMin: 5 },
  { id: "signal_expiry", group: "trading", title: "Hết hạn tín hiệu", what: "Đánh dấu hết hạn các tín hiệu chờ duyệt quá thời gian", schedule: "Mỗi 5 phút", everyMin: 5 },
  { id: "outcome_processing", group: "trading", title: "Ghi nhận kết quả", what: "Ghi kết quả của các tín hiệu (kể cả tín hiệu bị bỏ qua, theo giả định) để học máy dùng", schedule: "Mỗi 30 phút", everyMin: 30 },
  { id: "daily_learning", group: "learning", title: "Học hằng ngày", what: "Phân tích kết quả lệnh và trả lời các câu hỏi nghiên cứu", schedule: "01:00 mỗi ngày (giờ VN)", periodH: 24 },
  { id: "forward_paper_snapshot", group: "learning", title: "Ảnh chụp chạy thử PAPER", what: "Ghi vốn ảo và tiến độ đánh giá chiến lược đang chạy", schedule: "01:30 mỗi ngày (giờ VN)", periodH: 24 },
  { id: "weekly_learning", group: "learning", title: "Đánh giá hằng tuần", what: "Xem lại trạng thái thị trường và chiến lược", schedule: "02:00 Chủ nhật (giờ VN)", periodH: 24 * 7 },
  { id: "experiments", group: "learning", title: "Thí nghiệm tự động", what: "Chỉ chạy backtest các giả thuyết đã đăng ký; không đổi chiến lược", schedule: "08:00 Chủ nhật (giờ VN)", periodH: 24 * 7 },
  { id: "monthly_learning", group: "learning", title: "Đánh giá hằng tháng", what: "Tổng kết chiến lược trong tháng", schedule: "03:00 ngày 1 hằng tháng (giờ VN)", periodH: 24 * 31 },
];

export const GROUP_LABEL: Record<JobGroup, string> = {
  data: "Dữ liệu thị trường",
  trading: "Giao dịch giả lập",
  learning: "Học máy",
};

export type JobState = "ok" | "late" | "failed" | "unknown" | "stopped";

/** One job from GET /api/system/jobs (last runs survive API restarts). */
export interface ApiJob {
  id: string;
  name: string;
  kind: "interval" | "cron";
  every_seconds: number | null;
  cron: string | null;
  next_run_at: string | null;
  last_success_at: string | null;
  last_failure_at: string | null;
  last_error: string | null;
}

export interface JobsResponse {
  scheduler_running: boolean;
  jobs: ApiJob[];
}

export interface JobRow {
  job: Job;
  api: ApiJob;
  run: JobRun & { next: string | null; error: string | null };
}

/** Merge the backend job list with the Vietnamese descriptions and judge each job's state. */
export function jobRows(res: JobsResponse, now = Date.now()): JobRow[] {
  const meta = new Map(JOBS.map((j) => [j.id, j]));
  const rows = res.jobs.map((api) => {
    const job: Job = meta.get(api.id) ?? {
      id: api.id, group: api.kind === "cron" ? "learning" : "data", title: api.name, what: "",
      schedule: api.every_seconds ? `Mỗi ${duration(api.every_seconds)}` : "Theo lịch cố định",
    };
    const t = (x: string | null) => (x ? new Date(x).getTime() : null);
    const last = api.last_success_at;
    const failedLast = api.last_failure_at != null && (t(last) == null || t(api.last_failure_at)! > t(last)!);
    let state: JobState;
    if (!res.scheduler_running) state = "stopped";
    else if (failedLast) state = "failed";
    else if (!last) state = "unknown";
    else {
      const allowed = api.every_seconds != null
        ? api.every_seconds * 3 * 1000
        : (job.periodH ?? 24) * 3_600_000 + 3 * 3_600_000;
      state = now - t(last)! <= allowed ? "ok" : "late";
    }
    return { job, api, run: { last, state, next: api.next_run_at, error: failedLast ? api.last_error : null } };
  });
  const order = new Map(JOBS.map((j, i) => [j.id, i]));
  return rows.sort((a, b) => (order.get(a.job.id) ?? 99) - (order.get(b.job.id) ?? 99));
}

export interface JobRun {
  last: string | null;
  state: JobState;
}

export const JOB_STATE: Record<JobState, { label: string; tone: "gain" | "warn" | "muted" | "loss" }> = {
  ok: { label: "Đúng lịch", tone: "gain" },
  late: { label: "Trễ lịch", tone: "warn" },
  failed: { label: "Lỗi lần gần nhất", tone: "loss" },
  unknown: { label: "Chưa ghi nhận", tone: "muted" },
  stopped: { label: "Đã dừng", tone: "loss" },
};

/** "3180" seconds → "53 phút"; "93600" → "26 giờ". */
export function duration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return "—";
  const s = Math.max(0, seconds);
  if (s < 60) return `${Math.round(s)} giây`;
  if (s < 3570) return `${Math.round(s / 60)} phút`;
  if (s < 172_800) return `${Math.round((s / 3600) * 10) / 10} giờ`.replace(".", ",");
  return `${Math.round(s / 86_400)} ngày`;
}

export const TF_LABEL: Record<string, string> = { "1h": "1 giờ", "4h": "4 giờ", "1d": "1 ngày" };

/* ---------- audit log ---------- */

export type EventGroup = "trading" | "signal" | "learning" | "data" | "error";

export function eventGroup(type: string): EventGroup {
  if (/error|failed/.test(type)) return "error";
  if (/^paper_/.test(type)) return "trading";
  if (/^signal_/.test(type)) return "signal";
  if (/experiment|strategy|learning|proposal|quality/.test(type)) return "learning";
  return "data";
}

export const EVENT_GROUPS: { value: "all" | EventGroup; label: string }[] = [
  { value: "all", label: "Tất cả" },
  { value: "trading", label: "Lệnh giả lập" },
  { value: "signal", label: "Tín hiệu" },
  { value: "learning", label: "Học máy" },
  { value: "data", label: "Dữ liệu" },
  { value: "error", label: "Lỗi" },
];

export const SOURCE_LABEL: Record<string, string> = {
  collector: "Thu thập dữ liệu",
  history_backfill: "Bổ sung lịch sử",
  approval_service: "Duyệt tín hiệu",
  paper_executor: "Khớp lệnh giả lập",
  experiments: "Thí nghiệm",
  scheduler: "Lịch chạy",
  learning: "Học máy",
};

/** Path for one page of /api/system/events over the whole log, optionally limited to some types. */
export function eventsQuery(offset: number, limit: number, types: string[] | null): string {
  const p = new URLSearchParams({ limit: String(limit), offset: String(offset), activity_only: "false" });
  for (const t of types ?? []) p.append("type", t);
  return `/api/system/events?${p.toString()}`;
}
