"use client";

import { useRef, useState, type ReactNode } from "react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  ReferenceLine, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis,
} from "recharts";
import {
  Activity, ArrowLeftRight, ArrowUpDown, BrainCircuit, ChevronDown, Download, LayoutDashboard,
} from "lucide-react";
import {
  ActionMenu, ConfirmDialog, EmptyState, ErrorState, Hint, Metric, PortalRoot, Skeleton,
  ToastHost, TooltipProvider, money, pct, tone, useToast,
} from "./primitives";
import {
  SAMPLE_AI, SAMPLE_COINS, SAMPLE_DAYS, SAMPLE_EVENTS, SAMPLE_KPI, SAMPLE_LABEL, type SampleDay,
} from "./sample-data";
import "./tokens.css";

const AXIS = { fontSize: 12, fill: "#7e8696" } as const;
const GRID = "rgba(161,167,179,0.08)";
const axisMoney = (v: number) => money(v, { sign: false, d: 0 });

export function DesignSystemPreview({ fontClass = "" }: { fontClass?: string }) {
  const portal = useRef<HTMLDivElement>(null);
  return (
    <div className={`ds ${fontClass} fixed inset-0 z-50 overflow-y-auto`}>
      <PortalRoot.Provider value={portal}>
        <TooltipProvider>
          <ToastHost>
            <SampleBanner />
            <div className="mx-auto flex max-w-[1280px] flex-col gap-24 px-4 pb-24 pt-10 sm:px-6 md:px-10 [&>*]:min-w-0">
              <Intro />
              <DashboardMockup />
              <TypographySection />
              <ColorSection />
              <ComponentsSection />
              <ChartsSection />
            </div>
          </ToastHost>
        </TooltipProvider>
      </PortalRoot.Provider>
      <div ref={portal} />
    </div>
  );
}

function SampleBanner() {
  return (
    <div className="sticky top-0 z-10 border-b border-[rgba(251,191,36,0.25)] bg-[#1a1710] px-6 py-2 text-center text-[13px] text-[#fbbf24]">
      {SAMPLE_LABEL}
    </div>
  );
}

function Section({ id, title, lead, children }: { id: string; title: string; lead?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <h2 id={id} className="t-page">{title}</h2>
        {lead && <p className="t-small max-w-[720px]">{lead}</p>}
      </div>
      {children}
    </section>
  );
}

function Intro() {
  return (
    <header className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Logo size={32} />
        <span className="badge badge-paper">PAPER</span>
      </div>
      <h1 className="t-display">Hệ thống thiết kế — Premium Minimal Fintech</h1>
      <p className="t-body c-2 max-w-[720px]">
        Bản xem trước để duyệt trước khi áp dụng cho toàn bộ dashboard. Tất cả số liệu trên trang này là dữ liệu mẫu,
        không lấy từ bot và không phải kết quả giao dịch.
      </p>
    </header>
  );
}

/* ───────────────────────── brand ───────────────────────── */

/** Mark: a rising step line inside a rounded square — money growing, drawn as a chart. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role="img" aria-label="AI Investor Bot">
      <rect width="32" height="32" rx="9" fill="#151a23" stroke="rgba(161,167,179,0.18)" />
      <path d="M8 21.5 13.5 16l4 3.5L24 11" fill="none" stroke="#668cff" strokeWidth="2.25"
        strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24" cy="11" r="2.25" fill="#9b87f5" />
    </svg>
  );
}

/* ───────────────────────── dashboard mockup ───────────────────────── */

const NAV = [
  { icon: LayoutDashboard, label: "Tổng quan", current: true, subs: [] as string[] },
  { icon: ArrowLeftRight, label: "Giao dịch", subs: ["Tín hiệu", "Vị thế đang mở", "Lịch sử lệnh", "Thị trường"] },
  { icon: BrainCircuit, label: "Trí tuệ AI", subs: ["Tổng quan học máy", "Khám phá chiến lược", "Thí nghiệm", "Backtest", "Quy luật", "Nhận định", "Đề xuất chiến lược", "Phiên bản chiến lược", "Cổng chất lượng"] },
  { icon: Activity, label: "Hệ thống", subs: ["Tình trạng", "Nguồn dữ liệu", "Lịch chạy", "Nhật ký", "Cài đặt"] },
];

function DashboardMockup() {
  const [range, setRange] = useState("30 ngày");
  const [bucket, setBucket] = useState("Ngày");
  return (
    <Section id="mock" title="Mô phỏng: trang Tổng quan" lead="Bố cục đề xuất cho trang chính. Thanh bên chỉ còn 4 mục; số tiền lời/lỗ là thứ nổi bật nhất; không xếp mọi thứ thành lưới thẻ.">
      <div className="overflow-hidden rounded-[14px] border border-[rgba(161,167,179,0.12)]">
        <div className="flex min-h-[860px]">
          {/* sidebar */}
          <nav aria-label="Điều hướng (mô phỏng)" className="hidden w-[232px] flex-none flex-col gap-6 border-r border-[rgba(161,167,179,0.1)] bg-[#0b0d12] p-4 lg:flex">
            <div className="flex items-center gap-2.5 px-1">
              <Logo size={28} />
              <div className="leading-tight">
                <div className="text-[14px] font-semibold">AI Investor</div>
                <div className="t-caption">Giao dịch giả lập</div>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              {NAV.map((n) => (
                <div key={n.label}>
                  <div className="nav-item" aria-current={n.current ? "page" : undefined}>
                    <n.icon size={18} strokeWidth={1.75} aria-hidden className={n.label === "Trí tuệ AI" ? "c-violet" : undefined} />
                    <span className="flex-1">{n.label}</span>
                    {n.subs.length > 0 && <ChevronDown size={14} className="c-3" aria-hidden />}
                  </div>
                  {n.label === "Giao dịch" && n.subs.map((s) => <div key={s} className="nav-sub">{s}</div>)}
                </div>
              ))}
            </div>
          </nav>

          <div className="min-w-0 flex-1 bg-[#0b0d12]">
            {/* status header */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-[rgba(161,167,179,0.1)] px-6 py-3 text-[13px] text-[#a1a7b3]">
              <span className="badge badge-paper">PAPER</span>
              <span className="flex items-center gap-2"><span className="dot c-gain" aria-hidden />Hệ thống ổn định</span>
              <span className="flex items-center gap-2"><span className="dot c-gain" aria-hidden />Dữ liệu mới</span>
              <span>Cập nhật 08:15 UTC</span>
              <span className="ml-auto">Chiến lược <span className="text-[#f3f4f6]">v12</span></span>
            </div>

            <div className="flex min-w-0 flex-col gap-10 p-4 sm:p-6 md:p-8">
              {/* title + filters */}
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h3 className="t-page">Tổng quan</h3>
                  <p className="t-small">SMA50 Trend + Short RS-1 · tính từ 22/12/2026 · giờ UTC</p>
                </div>
                <div className="flex min-w-0 max-w-full flex-wrap gap-2">
                  <div className="seg" role="group" aria-label="Khoảng thời gian">
                    {["7 ngày", "30 ngày", "90 ngày", "1 năm", "Toàn bộ"].map((r) => (
                      <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>{r}</button>
                    ))}
                  </div>
                  <select className="select" aria-label="Coin" defaultValue="all">
                    <option value="all">Tất cả coin</option>
                    {SAMPLE_COINS.map((c) => <option key={c.symbol}>{c.symbol}</option>)}
                  </select>
                </div>
              </div>

              {/* hero + KPIs: one row, dividers instead of cards */}
              <div className="flex flex-col gap-8">
                <div className="flex flex-col gap-2">
                  <div className="t-label flex items-center gap-1.5">
                    Lời / lỗ ròng · {range}
                    <Hint>Tổng lời/lỗ của các lệnh đã đóng, đã trừ phí, spread và trượt giá. Lệnh đang mở không tính.</Hint>
                  </div>
                  <div className={`t-hero num ${tone(SAMPLE_KPI.net)}`}>{money(SAMPLE_KPI.net)} <span className="text-[18px] font-medium c-2">USDT</span></div>
                  <div className="t-small">
                    <span className={tone(SAMPLE_KPI.returnPct)}>{pct(SAMPLE_KPI.returnPct, { sign: true, d: 2 })}</span> so với vốn 10.000 USDT ·
                    kỳ trước {money(SAMPLE_KPI.previousNet)}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-x-6 gap-y-6 border-t border-[rgba(161,167,179,0.1)] pt-6 sm:grid-cols-3 lg:grid-cols-5 lg:gap-0">
                  {[
                    <Metric key="c" label="Lệnh đã đóng" value={SAMPLE_KPI.closed} sub={`${SAMPLE_KPI.wins} thắng · ${SAMPLE_KPI.losses} thua · ${SAMPLE_KPI.open} đang mở`} />,
                    <Metric key="w" label="Tỉ lệ thắng" value={pct(SAMPLE_KPI.winRate)} sub={<span className="c-amber">Mẫu nhỏ: cần ≥ 30 lệnh</span>}
                      hint="Chỉ tính lệnh đã đóng. Dưới 30 lệnh thì con số này chưa đáng tin." />,
                    <Metric key="p" label="Profit Factor" value={SAMPLE_KPI.profitFactor.toFixed(2).replace(".", ",")} sub="Lãi gộp ÷ lỗ gộp"
                      hint="Trên 1 là có lời. Hiện “—” khi chưa có lệnh lỗ nào (không chia được)." />,
                    <Metric key="d" label="Sụt giảm lớn nhất" value={pct(SAMPLE_KPI.maxDrawdown, { sign: true })} valueClass="c-loss" sub="Từ đỉnh vốn" />,
                    <Metric key="f" label="Chi phí giao dịch" value={money(SAMPLE_KPI.costs, { sign: false })} sub={`${pct(SAMPLE_KPI.costsPctOfGross)} lãi gộp`} />,
                  ].map((m, i) => (
                    <div key={i} className={i > 0 ? "lg:border-l lg:border-[rgba(161,167,179,0.1)] lg:px-6" : "lg:pr-6"}>{m}</div>
                  ))}
                </div>
              </div>

              {/* profit chart */}
              <div className="surface p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="t-section">Lợi nhuận ròng theo thời gian</div>
                    <div className="t-caption">USDT · chỉ lệnh đã đóng · ngày theo giờ UTC · cột mờ = kỳ chưa kết thúc</div>
                  </div>
                  <div className="seg" role="group" aria-label="Gộp theo">
                    {["Ngày", "Tuần", "Tháng"].map((b) => (
                      <button key={b} type="button" aria-pressed={bucket === b} onClick={() => setBucket(b)}>{b}</button>
                    ))}
                  </div>
                </div>
                <div className="t-label mb-2">Lũy kế</div>
                <CumulativeChart height={200} />
                <div className="t-label mb-2 mt-6">Theo {bucket.toLowerCase()}</div>
                <PeriodBars height={130} />
              </div>

              {/* coins + AI + activity */}
              <div className="grid gap-10 xl:grid-cols-[1.4fr_1fr]">
                <div className="flex flex-col gap-4">
                  <div className="flex items-baseline justify-between">
                    <div className="t-section">Hiệu suất theo coin</div>
                    <span className="t-caption">{range}</span>
                  </div>
                  <CoinTable />
                </div>
                <div className="flex flex-col gap-10">
                  <AiSummary />
                  <RecentActivity />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Section>
  );
}

function CoinTable() {
  const [sortDesc, setSortDesc] = useState(true);
  const rows = [...SAMPLE_COINS].sort((a, b) => (sortDesc ? b.net - a.net : a.net - b.net));
  const max = Math.max(...SAMPLE_COINS.map((c) => Math.abs(c.net)));
  return (
    <div className="overflow-x-auto" tabIndex={0}>
      <table className="table">
        <thead>
          <tr>
            <th scope="col">Coin</th>
            <th scope="col" className="r" aria-sort={sortDesc ? "descending" : "ascending"}>
              <button type="button" onClick={() => setSortDesc(!sortDesc)}>Lời/lỗ ròng <ArrowUpDown size={12} aria-hidden /></button>
            </th>
            <th scope="col" className="hidden sm:table-cell" aria-label="Biểu đồ lời/lỗ" />
            <th scope="col" className="r">Lệnh</th>
            <th scope="col" className="r">Thắng</th>
            <th scope="col" className="r">PF</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.symbol}>
              <td className="font-medium">{c.symbol}</td>
              <td className={`r num ${tone(c.net)}`}>{money(c.net)}</td>
              <td className="hidden w-[30%] sm:table-cell">
                <div className="relative h-2" aria-hidden>
                  <div className="absolute left-1/2 top-[-4px] h-4 w-px bg-[rgba(161,167,179,0.25)]" />
                  <div className="absolute top-0 h-2 rounded-sm" style={{
                    background: c.net >= 0 ? "var(--gain-fill)" : "var(--loss-fill)",
                    width: `${(Math.abs(c.net) / max) * 50}%`,
                    left: c.net >= 0 ? "50%" : `${50 - (Math.abs(c.net) / max) * 50}%`,
                  }} />
                </div>
              </td>
              <td className="r num">{c.closed}</td>
              <td className="r num">
                {pct(c.winRate)}
                {c.closed < 30 && <span className="sr-only"> (mẫu nhỏ)</span>}
              </td>
              <td className="r num">{c.profitFactor == null ? <span className="c-3" title="Chưa có lệnh lỗ">—</span> : c.profitFactor.toFixed(2).replace(".", ",")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="t-caption mt-3">Mọi coin đều dưới 30 lệnh: tỉ lệ thắng và PF mới chỉ mang tính tham khảo.</p>
    </div>
  );
}

function AiSummary() {
  const a = SAMPLE_AI;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <BrainCircuit size={16} strokeWidth={1.75} className="c-violet" aria-hidden />
        <div className="t-section">Tiến độ học máy</div>
      </div>
      <div className="grid grid-cols-3 gap-4">
        <Metric label="Thí nghiệm" value={a.experiments} />
        <Metric label="Đạt kiểm định" value={a.passed} valueClass="c-gain" />
        <Metric label="Bị loại" value={a.rejected} />
      </div>
      <div className="t-small">
        Đã đánh giá <span className="num text-[#f3f4f6]">{a.evaluated}</span> cấu hình. PF ứng viên tốt nhất{" "}
        <span className="num text-[#f3f4f6]">{a.candidatePf.toFixed(2).replace(".", ",")}</span> so với chiến lược gốc{" "}
        <span className="num text-[#f3f4f6]">{a.baselinePf.toFixed(2).replace(".", ",")}</span> (trên dữ liệu kiểm định, chưa phải bằng chứng thật).
      </div>
      <div className="flex items-start gap-2 rounded-[10px] bg-[rgba(155,135,245,0.08)] px-3 py-2.5 text-[13px]">
        <span className="badge badge-ai flex-none">Đang nghiên cứu</span>
        <span className="c-2">{a.researching}</span>
      </div>
    </div>
  );
}

function RecentActivity() {
  const cls = { gain: "c-gain", loss: "c-loss", neutral: "c-3", warn: "c-amber", ai: "c-violet" } as const;
  return (
    <div className="flex flex-col gap-3">
      <div className="t-section">Hoạt động gần đây</div>
      <ol className="flex flex-col">
        {SAMPLE_EVENTS.map((e, i) => (
          <li key={i} className="flex gap-3 border-t border-[rgba(161,167,179,0.1)] py-2.5 text-[13px] first:border-t-0">
            <span className="num w-11 flex-none c-3">{e.time}</span>
            <span className={`dot mt-[7px] ${cls[e.tone]}`} aria-hidden />
            <span className="c-2">{e.text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ───────────────────────── charts ───────────────────────── */

function tipBox(title: string, rows: [string, string, string?][]) {
  return (
    <div className="ds-pop ds-tooltip" style={{ color: "#f3f4f6" }}>
      <div className="mb-1 text-[12px] text-[#a1a7b3]">{title}</div>
      {rows.map(([k, v, c]) => (
        <div key={k} className="flex justify-between gap-6 text-[13px]">
          <span className="text-[#a1a7b3]">{k}</span>
          <span style={{ fontVariantNumeric: "tabular-nums", color: c }}>{v}</span>
        </div>
      ))}
    </div>
  );
}

function CumulativeChart({ height }: { height: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={SAMPLE_DAYS} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="day" tick={AXIS} tickLine={false} axisLine={false} interval={4} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} width={48} tickFormatter={axisMoney} />
        <ReferenceLine y={0} stroke="rgba(161,167,179,0.3)" />
        <RTooltip cursor={{ stroke: "rgba(161,167,179,0.3)" }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const d = payload[0].payload as SampleDay;
            return tipBox(`${d.day} (UTC)`, [["Lũy kế", `${money(d.cumulative)} USDT`]]);
          }} />
        <Line type="linear" dataKey="cumulative" stroke="#668cff" strokeWidth={2} dot={false}
          activeDot={{ r: 4, stroke: "#151a23", strokeWidth: 2 }} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

function PeriodBars({ height }: { height: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={SAMPLE_DAYS} margin={{ top: 4, right: 8, bottom: 0, left: 0 }} barCategoryGap={2}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="day" tick={AXIS} tickLine={false} axisLine={false} interval={4} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} width={48} tickFormatter={axisMoney} />
        <ReferenceLine y={0} stroke="rgba(161,167,179,0.3)" />
        <RTooltip cursor={{ fill: "rgba(161,167,179,0.06)" }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const d = payload[0].payload as SampleDay;
            return tipBox(`${d.day} (UTC)${d.incomplete ? " · chưa hết ngày" : ""}`, [
              ["Lời/lỗ ròng", `${money(d.net)} USDT`, d.net > 0 ? "#34d399" : d.net < 0 ? "#f87171" : undefined],
            ]);
          }} />
        <Bar dataKey="net" radius={[3, 3, 3, 3]} maxBarSize={18} isAnimationActive={false}>
          {SAMPLE_DAYS.map((d) => (
            <Cell key={d.day} fill={d.net >= 0 ? "#0fa57a" : "#f0605d"} fillOpacity={d.incomplete ? 0.45 : 1} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

function ChartsSection() {
  const wl = [
    { name: "Thắng", value: SAMPLE_KPI.wins, fill: "#0fa57a" },
    { name: "Thua", value: SAMPLE_KPI.losses, fill: "#f0605d" },
  ];
  return (
    <Section id="charts" title="Biểu đồ" lead="Mỗi biểu đồ trả lời một câu hỏi. Lời màu xanh, lỗ màu đỏ, luôn kèm dấu +/− và vị trí trên/dưới vạch 0 (người mù màu vẫn đọc được). Xanh dương cho đường lũy kế; tím chỉ dành cho nhận diện AI, không bao giờ là một chuỗi dữ liệu.">
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard q="Tổng tiền lời/lỗ đã tăng giảm thế nào?" kind="Đường — lũy kế"><CumulativeChart height={220} /></ChartCard>
        <ChartCard q="Mỗi ngày lời hay lỗ bao nhiêu?" kind="Cột — theo kỳ"><PeriodBars height={220} /></ChartCard>
        <ChartCard q="Vốn từng sụt sâu nhất bao nhiêu?" kind="Vùng — sụt giảm từ đỉnh">
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={SAMPLE_DAYS} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="day" tick={AXIS} tickLine={false} axisLine={false} interval={4} />
              <YAxis tick={AXIS} tickLine={false} axisLine={false} width={48} tickFormatter={(v: number) => pct(v, { sign: false })} />
              <RTooltip cursor={{ stroke: "rgba(161,167,179,0.3)" }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload as SampleDay;
                  return tipBox(`${d.day} (UTC)`, [["Sụt giảm", pct(d.drawdown, { sign: true, d: 2 }), "#f87171"]]);
                }} />
              <Area type="linear" dataKey="drawdown" stroke="#f0605d" strokeWidth={2} fill="rgba(240,96,93,0.14)" isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard q="Bao nhiêu lệnh thắng, bao nhiêu lệnh thua?" kind="Donut — tỉ lệ thắng/thua">
          <div className="flex h-[220px] items-center gap-8">
            <div className="relative h-[180px] w-[180px] flex-none">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={wl} dataKey="value" innerRadius={62} outerRadius={84} paddingAngle={2} stroke="#151a23" strokeWidth={2} isAnimationActive={false}>
                    {wl.map((w) => <Cell key={w.name} fill={w.fill} />)}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="t-metric num">{pct(SAMPLE_KPI.winRate)}</span>
                <span className="t-caption">thắng</span>
              </div>
            </div>
            <ul className="flex flex-col gap-3 text-[13px]">
              {wl.map((w) => (
                <li key={w.name} className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: w.fill }} aria-hidden />
                  <span className="c-2 w-12">{w.name}</span>
                  <span className="num">{w.value} lệnh</span>
                </li>
              ))}
              <li className="t-caption">Mẫu nhỏ ({SAMPLE_KPI.closed} lệnh)</li>
            </ul>
          </div>
        </ChartCard>
      </div>
    </Section>
  );
}

function ChartCard({ q, kind, children }: { q: string; kind: string; children: ReactNode }) {
  return (
    <figure className="surface m-0 flex flex-col gap-4 p-6">
      <figcaption>
        <div className="t-section">{q}</div>
        <div className="t-caption">{kind} · dữ liệu mẫu</div>
      </figcaption>
      {children}
    </figure>
  );
}

/* ───────────────────────── foundations ───────────────────────── */

function TypographySection() {
  const rows: [string, string, ReactNode][] = [
    ["Display · 40/600", "t-display", "Lời ròng tháng 12"],
    ["Số nổi bật · 36/600 · tabular", "t-hero num", "+1.284,50 USDT"],
    ["Tiêu đề trang · 24/600", "t-page", "Lịch sử lệnh"],
    ["Tiêu đề mục · 16/600", "t-section", "Hiệu suất theo coin"],
    ["Chỉ số · 22/600 · tabular", "t-metric num", "54,2%"],
    ["Nội dung · 14/400", "t-body", "Bot đóng lệnh khi giá đóng cửa ngày nằm dưới SMA50."],
    ["Phụ · 13/400", "t-small", "Đã trừ phí, spread và trượt giá."],
    ["Nhãn · 12/500 · không viết hoa", "t-label", "Tỉ lệ thắng"],
    ["Chú thích · 12/400", "t-caption", "Cập nhật 08:15 UTC"],
  ];
  return (
    <Section id="type" title="Chữ" lead="Một họ chữ duy nhất: Geist (bản 1.10, đủ dấu tiếng Việt), tự host qua gói geist. Geist Mono chỉ cho mã kỹ thuật (ID lệnh). Số tiền luôn dùng chữ số đều cột (tabular).">
      <div className="flex flex-col">
        {rows.map(([meta, cls, sample]) => (
          <div key={meta} className="grid grid-cols-1 items-baseline gap-2 border-t border-[rgba(161,167,179,0.1)] py-4 md:grid-cols-[260px_1fr]">
            <span className="t-caption">{meta}</span>
            <span className={cls}>{sample}</span>
          </div>
        ))}
        <div className="grid grid-cols-1 items-baseline gap-2 border-t border-[rgba(161,167,179,0.1)] py-4 md:grid-cols-[260px_1fr]">
          <span className="t-caption">Mono · 12 · mã kỹ thuật</span>
          <span className="mono c-2">sig_8f3a1c · BTCUSDT · 1d</span>
        </div>
        <div className="grid grid-cols-1 gap-2 border-t border-[rgba(161,167,179,0.1)] py-4 md:grid-cols-[260px_1fr]">
          <span className="t-caption">Số căn cột (tabular)</span>
          <div className="num flex flex-col items-end text-[15px] md:w-[180px]">
            <span className="c-gain">+1.111,11</span><span className="c-loss">−888,08</span><span>10.000,00</span>
          </div>
        </div>
      </div>
    </Section>
  );
}

function Swatch({ name, hex, note }: { name: string; hex: string; note?: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="h-10 w-10 flex-none rounded-[8px] border border-[rgba(161,167,179,0.18)]" style={{ background: hex }} aria-hidden />
      <div className="min-w-0">
        <div className="text-[13px]">{name}</div>
        <div className="mono c-3">{hex}{note ? ` · ${note}` : ""}</div>
      </div>
    </div>
  );
}

function ColorSection() {
  const groups: [string, [string, string, string?][]][] = [
    ["Nền", [["Nền chính", "#0B0D12"], ["Nền phụ", "#10141C"], ["Nền nổi", "#171C26"]]],
    ["Bề mặt", [["Bề mặt", "#151A23"], ["Bề mặt 2", "#1B2230"], ["Khi rê chuột", "#202938"]]],
    ["Chữ", [["Chính", "#F3F4F6", "15,9:1"], ["Phụ", "#A1A7B3", "7,2:1"], ["Mờ", "#7E8696", "4,8:1 (đã chỉnh từ #737B8A)"]]],
    ["Nhấn", [["Xanh dương — hành động, đường lũy kế", "#668CFF"], ["Tím — chỉ nhận diện AI", "#9B87F5"], ["Hổ phách — cảnh báo, PAPER", "#FBBF24"]]],
    ["Tiền — chữ", [["Lời", "#34D399", "9,1:1"], ["Lỗ", "#F87171", "6,3:1"]]],
    ["Tiền — biểu đồ", [["Cột lời", "#0FA57A"], ["Cột lỗ", "#F0605D", "ΔE mù màu 8,0"]]],
  ];
  return (
    <Section id="color" title="Màu" lead="Màu nhấn dùng tiết chế. Tỉ lệ tương phản tính trên bề mặt #151A23. Trạng thái luôn có chữ đi kèm, không chỉ dựa vào màu.">
      <div className="grid gap-x-10 gap-y-8 md:grid-cols-2 xl:grid-cols-3">
        {groups.map(([g, items]) => (
          <div key={g} className="flex flex-col gap-3">
            <div className="t-label">{g}</div>
            {items.map(([n, h, note]) => <Swatch key={n} name={n} hex={h} note={note} />)}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <span className="badge badge-gain"><span className="dot" aria-hidden />Hoạt động tốt</span>
        <span className="badge badge-warn"><span className="dot" aria-hidden />Dữ liệu trễ</span>
        <span className="badge badge-loss"><span className="dot" aria-hidden />Lỗi thu thập</span>
        <span className="badge badge-neutral"><span className="dot" aria-hidden />Tạm dừng</span>
        <span className="badge badge-info">Long giả lập</span>
        <span className="badge badge-ai">Short giả định</span>
        <span className="badge badge-neutral">Không vào lệnh</span>
        <span className="badge badge-paper">PAPER</span>
      </div>
    </Section>
  );
}

function ComponentsSection() {
  const toast = useToast();
  const [retry, setRetry] = useState(0);
  return (
    <Section id="components" title="Thành phần" lead="Nút, ô nhập, chọn, tab, huy hiệu, chú giải, hộp thoại, thông báo, bảng và các trạng thái tải / trống / lỗi / thiếu mẫu.">
      <Group title="Nút">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-primary">Chạy backtest</button>
          <button type="button" className="btn btn-secondary"><Download size={16} aria-hidden />Xuất CSV</button>
          <button type="button" className="btn btn-ghost">Huỷ</button>
          <button type="button" className="btn btn-danger">Đóng vị thế</button>
          <button type="button" className="btn btn-primary" disabled>Đang chạy…</button>
          <button type="button" className="btn btn-sm btn-secondary">Nhỏ</button>
        </div>
      </Group>

      <Group title="Ô nhập và chọn">
        <div className="grid max-w-[760px] gap-4 sm:grid-cols-3">
          <label className="field"><span className="t-label">Coin</span>
            <select className="select" defaultValue="BTC/USDT">{SAMPLE_COINS.map((c) => <option key={c.symbol}>{c.symbol}</option>)}</select>
          </label>
          <label className="field"><span className="t-label">Từ ngày (UTC)</span><input className="input" type="date" defaultValue="2026-01-01" /></label>
          <label className="field"><span className="t-label">Ghi chú</span>
            <input className="input is-error" placeholder="Lý do từ chối" aria-invalid="true" aria-describedby="note-err" />
            <span id="note-err" className="hint-error">Cần nhập lý do</span>
          </label>
        </div>
      </Group>

      <Group title="Tab, menu, hộp thoại, chú giải, thông báo">
        <div className="flex flex-col gap-6">
          <Tabs />
          <div className="flex flex-wrap items-center gap-3">
            <ActionMenu trigger={<>Thao tác <ChevronDown size={14} aria-hidden /></>} items={["Xem chi tiết", "Xem lại quyết định", "Sao chép mã lệnh"]} />
            <ConfirmDialog trigger="Đóng vị thế" danger title="Đóng vị thế BTC/USDT?"
              description="Bot sẽ đóng vị thế giả lập này theo giá hiện tại. Không có tiền thật nào được giao dịch." confirm="Đóng vị thế" />
            <button type="button" className="btn btn-secondary"
              onClick={() => toast.add({ title: "Đã chạy backtest", description: "Kết quả mẫu đã sẵn sàng (thông báo mẫu)." })}>
              Hiện thông báo
            </button>
            <span className="flex items-center gap-1.5 text-[13px] c-2">Rê chuột vào biểu tượng
              <Hint>Chú giải ngắn, giải thích một chỉ số bằng lời thường.</Hint>
            </span>
          </div>
        </div>
      </Group>

      <Group title="Bảng (căn phải số, sắp xếp được)">
        <div className="surface p-2"><CoinTable /></div>
      </Group>

      <Group title="Trạng thái">
        <div className="grid items-start gap-6 md:grid-cols-2">
          <div className="surface flex flex-col gap-3 p-6">
            <div className="t-label">Đang tải</div>
            <Skeleton w={120} h={14} /><Skeleton w={220} h={36} /><Skeleton w="100%" h={120} />
          </div>
          <div className="surface"><EmptyState title="Chưa có lệnh nào đóng trong khoảng này" text="Biểu đồ sẽ hiện khi chiến lược đóng lệnh đầu tiên. Lệnh đang mở không được tính vào lời/lỗ." /></div>
          <ErrorState title="Không tải được dữ liệu lời/lỗ" text={`API không phản hồi (lần thử ${retry + 1}). Số liệu cũ không được hiển thị như số mới.`} onRetry={() => setRetry(retry + 1)} />
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-3 rounded-[10px] border border-[rgba(251,191,36,0.25)] bg-[rgba(251,191,36,0.06)] p-4 text-[13px]">
              <span className="badge badge-warn flex-none">Dữ liệu trễ</span>
              <span className="c-2">Nến 1h ETH/USDT cập nhật lần cuối 47 phút trước. Các chỉ số có thể chưa mới.</span>
            </div>
            <div className="flex items-start gap-3 rounded-[10px] border border-[rgba(161,167,179,0.14)] p-4 text-[13px]">
              <span className="badge badge-neutral flex-none">Chưa đủ mẫu</span>
              <span className="c-2">Thắng 2/2 lệnh (100%) — quá ít để kết luận chiến lược có lời.</span>
            </div>
          </div>
        </div>
      </Group>
    </Section>
  );
}

function Tabs() {
  const tabs = ["Tín hiệu", "Vị thế đang mở", "Lịch sử lệnh"];
  const [t, setT] = useState(tabs[0]);
  return (
    <div className="tabs" role="tablist" aria-label="Giao dịch (mẫu)">
      {tabs.map((x) => <button key={x} type="button" role="tab" aria-selected={t === x} onClick={() => setT(x)}>{x}</button>)}
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid gap-4 border-t border-[rgba(161,167,179,0.1)] pt-6 lg:grid-cols-[200px_1fr]">
      <div className="t-label">{title}</div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
