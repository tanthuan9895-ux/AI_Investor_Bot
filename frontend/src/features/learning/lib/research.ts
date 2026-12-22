/**
 * Reading experiment and insight payloads for the learning overview.
 * Selection and grouping only: verdicts and values come from the backend as-is.
 */

import type { ExperimentCriterion, ExperimentRow, InsightRow } from "../api/learning-api";
import { describeOverrides, insightKey, parseOverrideText } from "./labels";

export const passed = (e: ExperimentRow) => e.verdict === "VALIDATED" || e.verdict === "ACCEPTED";
export const rejected = (e: ExperimentRow) => e.verdict === "REJECTED";
export const inconclusive = (e: ExperimentRow) => e.verdict === "INCONCLUSIVE";
export const running = (e: ExperimentRow) => !e.verdict && /RUNNING|QUEUED|PENDING/i.test(e.status);

export function hypothesisOf(e: ExperimentRow): string {
  return e.reasons?.find((r) => r.hypothesis)?.hypothesis ?? `#${e.id}`;
}

/** The change being tested, in Vietnamese ("Nghỉ 24 giờ…, Dừng lỗ 2,5 × ATR (4h)"). */
export function changeOf(e: ExperimentRow): string {
  const o = e.spec?.overrides ?? parseOverrideText(e.description);
  const parts = describeOverrides(o);
  return parts.length ? parts.join(" · ") : e.description;
}

export function criteriaOf(e: ExperimentRow): ExperimentCriterion[] {
  return (e.reasons ?? []).filter((r) => r.criterion);
}

export function firstFailure(e: ExperimentRow): ExperimentCriterion | null {
  return (e.reasons ?? []).find((r) => r.criterion && r.pass === false) ?? null;
}

const BEATS_BASELINE = /vs baseline/i;

/** Passed the comparison against the baseline, but not every criterion. */
export const beatsBaseline = (e: ExperimentRow) =>
  (e.reasons ?? []).some((r) => r.criterion && BEATS_BASELINE.test(r.criterion) && r.pass === true);

/**
 * Not validated, yet partly encouraging: inconclusive, or better than the baseline on the
 * paired comparison. Ordered by number of criteria passed (a count, not a metric).
 */
export function promising(list: ExperimentRow[]): ExperimentRow[] {
  const score = (e: ExperimentRow) => (e.reasons ?? []).filter((r) => r.criterion && r.pass).length;
  return list
    .filter((e) => !passed(e) && e.verdict != null && (inconclusive(e) || beatsBaseline(e)))
    .sort((a, b) => score(b) - score(a) || b.id - a.id);
}

/** Latest insight per research question (insights arrive newest first). */
export function latestPerQuestion(list: InsightRow[]): InsightRow[] {
  const seen = new Set<string>();
  const out: InsightRow[] = [];
  for (const i of [...list].sort((a, b) => b.id - a.id)) {
    const k = insightKey(i);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(i);
  }
  return out;
}

export const answered = (i: InsightRow) => (i.details?.status ?? "ANSWERED").toUpperCase() === "ANSWERED";
