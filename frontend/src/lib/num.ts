/**
 * Vietnamese number display: dot grouping, comma decimals, a real minus sign (U+2212).
 * Missing values render as "—", never as 0. Display only: no metric is computed here.
 */

const nf = (d: number) =>
  new Intl.NumberFormat("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });

/** Signed by default ("+1.234,50"); sign:false prints only a minus for negatives. */
export function money(v: number | null | undefined, opts: { sign?: boolean; d?: number } = {}) {
  if (v == null || !Number.isFinite(v)) return "—";
  const s = nf(opts.d ?? 2).format(Math.abs(v));
  if (opts.sign === false) return (v < 0 ? "−" : "") + s;
  return (v > 0 ? "+" : v < 0 ? "−" : "") + s;
}

/** Percent, unsigned by default. */
export function pct(v: number | null | undefined, opts: { sign?: boolean; d?: number } = {}) {
  if (v == null || !Number.isFinite(v)) return "—";
  return money(v, { sign: opts.sign ?? false, d: opts.d ?? 1 }) + "%";
}

/** CSS class for the sign of a value (no class for zero or missing). */
export const toneClass = (v: number | null | undefined) =>
  v == null || v === 0 ? "" : v > 0 ? "c-gain" : "c-loss";

/** "22/12 · 09:14" in UTC. */
export function dayTime(iso: string | null | undefined) {
  if (!iso) return "—";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)} · ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

/** Market price: 2 decimals from 1 upward, 4 below (e.g. small-cap quotes). */
export function price(v: number | null | undefined) {
  if (v == null || !Number.isFinite(v)) return "—";
  return money(v, { sign: false, d: Math.abs(v) >= 1 ? 2 : 4 });
}

/** R multiple: "2,0R", signed when asked. */
export function rMultiple(v: number | null | undefined, signed = false) {
  if (v == null || !Number.isFinite(v)) return "—";
  return money(v, { sign: signed, d: 1 }) + "R";
}
