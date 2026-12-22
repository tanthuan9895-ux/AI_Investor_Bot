"use client";

import { Fragment, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { PageHeader } from "@/components/layout/page-header";
import { apiGet } from "@/lib/api/client";
import { dayTime, money, toneClass } from "@/lib/num";
import { Card, CardHead, Empty, Failed, Rows, Seg } from "@/features/learning/components/ui";
import type { SystemEvent } from "@/features/overview/api";
import { describeEvent } from "@/features/overview/describe";
import { ACT_ICON, STATUS_CLS, STATUS_ICON } from "@/features/overview/activity-icons";
import { Button } from "@/components/ui/button";
import { EVENT_GROUPS, SOURCE_LABEL, eventGroup, eventsQuery, type EventGroup } from "../model";

const S = ICON_STROKE;
const PAGE = 50;

interface EventsPage { events: SystemEvent[]; total: number; offset: number; limit: number }
interface EventTypes { types: { type: string; count: number }[] }

export function AuditView() {
  const [group, setGroup] = useState<"all" | EventGroup>("all");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<number | null>(null);

  // counts per group and the types inside each group, over the whole log
  const types = useQuery({
    queryKey: ["system", "event-types"],
    queryFn: () => apiGet<EventTypes>("/api/system/event-types"),
    refetchInterval: 60_000,
  });
  const typeRows = types.data?.types ?? [];
  const groupTypes = group === "all" ? null : typeRows.filter((t) => eventGroup(t.type) === group).map((t) => t.type);
  const q = useQuery({
    queryKey: ["system", "events", "audit", group, groupTypes, page],
    queryFn: () => apiGet<EventsPage>(eventsQuery(page * PAGE, PAGE, groupTypes)),
    enabled: group === "all" || types.isSuccess,
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });

  const total = q.data?.total ?? 0;
  const rows = (group !== "all" && groupTypes?.length === 0 ? [] : q.data?.events ?? []).map((e) => ({ e, a: describeEvent(e) }));
  const counts: Record<string, number | undefined> = types.data
    ? Object.fromEntries(EVENT_GROUPS.map((g) => [g.value, typeRows
        .filter((t) => g.value === "all" || eventGroup(t.type) === g.value).reduce((n, t) => n + t.count, 0)]))
    : {};
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const pick = (g: "all" | EventGroup) => { setGroup(g); setPage(0); setOpen(null); };

  return (
    <>
      <PageHeader
        title="Nhật ký"
        subtitle="Mọi sự kiện hệ thống ghi lại: lệnh giả lập, tín hiệu được duyệt hay bị chặn, thí nghiệm và dữ liệu. Bấm một dòng để xem nguyên văn."
      />
      <Card label="Sự kiện">
        <CardHead title="Sự kiện gần nhất">
          <Seg value={group} onChange={pick} label="Lọc theo nhóm"
            options={EVENT_GROUPS.map((g) => ({ value: g.value, label: counts[g.value] == null ? g.label : `${g.label} (${counts[g.value]!.toLocaleString("vi-VN")})` }))} />
        </CardHead>
        <div className="fx-caption mt-1">
          {total ? `${(page * PAGE + 1).toLocaleString("vi-VN")}–${Math.min(total, (page + 1) * PAGE).toLocaleString("vi-VN")} / ${total.toLocaleString("vi-VN")} sự kiện` : "—"} · mới nhất trước · giờ UTC
        </div>
        {q.isLoading || (group !== "all" && types.isLoading) ? <Rows n={8} /> : q.isError || types.isError ? (
          <Failed what="nhật ký" retry={() => { types.refetch(); q.refetch(); }} />
        ) : rows.length === 0 ? (
          <div className="mt-4"><Empty title="Không có sự kiện nào trong nhóm này" /></div>
        ) : (
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="fx-table">
              <thead>
                <tr><th>Sự kiện</th><th className="fx-hide-sm">Nguồn</th><th className="fx-hide-sm">Thời gian</th><th className="num">Giá trị</th><th className="fx-hide-sm">Trạng thái</th></tr>
              </thead>
              <tbody>
                {rows.map(({ e, a }) => {
                  const Icon = ACT_ICON[a.icon];
                  const SIcon = STATUS_ICON[a.tone];
                  const isOpen = open === e.id;
                  return (
                    <Fragment key={e.id}>
                      <tr className="cursor-pointer" onClick={() => setOpen(isOpen ? null : e.id)}>
                        <td>
                          <button type="button" className="flex items-center gap-3 text-left" aria-expanded={isOpen}
                            onClick={(ev) => { ev.stopPropagation(); setOpen(isOpen ? null : e.id); }}>
                            <span className="fx-muted">{isOpen ? <ChevronDown size={14} strokeWidth={S} /> : <ChevronRight size={14} strokeWidth={S} />}</span>
                            <span className={`fx-row-icon ${a.icon === "close" || a.icon === "open" ? "" : "dim"}`}><Icon size={16} strokeWidth={S} /></span>
                            <span>
                              <span className="block">{a.title}</span>
                              <span className="fx-caption block">{a.detail}</span>
                              <span className="fx-caption fx-show-sm">{dayTime(e.created_at)}</span>
                            </span>
                          </button>
                        </td>
                        <td className="fx-hide-sm fx-muted-2">{SOURCE_LABEL[e.source] ?? e.source}</td>
                        <td className="fx-hide-sm fx-muted-2 num whitespace-nowrap">{dayTime(e.created_at)}</td>
                        <td className={`num ${toneClass(a.value)}`}>{a.value == null ? <span className="fx-muted">—</span> : `${money(a.value)} USDT`}</td>
                        <td className="fx-hide-sm"><span className={`fx-status ${STATUS_CLS[a.tone]}`}><SIcon size={14} strokeWidth={S} />{a.status}</span></td>
                      </tr>
                      {isOpen && (
                        <tr>
                          <td colSpan={5} style={{ paddingTop: 0 }}>
                            <div className="rounded-[12px] px-4 py-3 text-[12px] leading-relaxed fx-muted-2" style={{ background: "var(--fx-card-2)" }}>
                              <div className="fx-caption mb-1">Nguyên văn từ hệ thống (tiếng Anh) · #{e.id} · {e.type}</div>
                              <div className="break-words">{e.message}</div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <nav className="mt-4 flex items-center justify-end gap-3" aria-label="Phân trang nhật ký">
            <span className="fx-caption">Trang {page + 1} / {pages}</span>
            <Button variant="outline" size="sm" onClick={() => { setPage(page - 1); setOpen(null); }} disabled={page === 0}>
              <ChevronLeft size={14} strokeWidth={S} />Mới hơn
            </Button>
            <Button variant="outline" size="sm" onClick={() => { setPage(page + 1); setOpen(null); }} disabled={page + 1 >= pages}>
              Cũ hơn<ChevronRight size={14} strokeWidth={S} />
            </Button>
          </nav>
        )}
      </Card>
    </>
  );
}
