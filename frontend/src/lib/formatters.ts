import {
  format,
  parseISO,
  isValid,
} from "date-fns";

const PLACEHOLDER = "--";

function isNullish(value: unknown): value is null | undefined {
  return value === null || value === undefined;
}

function safeNumber(value: number | null | undefined): number | null {
  if (isNullish(value) || !Number.isFinite(value)) return null;
  return value;
}

/**
 * Format a number as currency: "$1,234.56"
 */
export function formatCurrency(
  value: number | null | undefined,
  decimals: number = 2
): string {
  const n = safeNumber(value);
  if (n === null) return PLACEHOLDER;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(n);
}

/**
 * Format a price value: "65,432.10"
 */
export function formatPrice(
  value: number | null | undefined,
  symbol?: string
): string {
  const n = safeNumber(value);
  if (n === null) return PLACEHOLDER;
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
  return symbol ? `${formatted} ${symbol}` : formatted;
}

/**
 * Format a percentage with sign: "+12.34%" or "-5.67%"
 */
export function formatPercent(
  value: number | null | undefined,
  decimals: number = 2
): string {
  const n = safeNumber(value);
  if (n === null) return PLACEHOLDER;
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toFixed(decimals)}%`;
}

/**
 * Format PnL with sign and currency: "+$123.45" or "-$45.67"
 */
export function formatPnl(value: number | null | undefined): string {
  const n = safeNumber(value);
  if (n === null) return PLACEHOLDER;
  const abs = Math.abs(n);
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  if (n >= 0) return `+$${formatted}`;
  return `-$${formatted}`;
}

/**
 * Format risk/reward ratio: "2.5R"
 */
export function formatRR(value: number | null | undefined): string {
  const n = safeNumber(value);
  if (n === null) return PLACEHOLDER;
  return `${n.toFixed(1)}R`;
}

/**
 * Format a plain number with commas: "1,234"
 */
export function formatNumber(
  value: number | null | undefined,
  decimals: number = 0
): string {
  const n = safeNumber(value);
  if (n === null) return PLACEHOLDER;
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(n);
}

/**
 * Relative time in Vietnamese: "vừa xong", "5 phút trước", "19 giờ trước", "3 ngày trước".
 */
export function formatRelativeTime(
  dateStr: string | null | undefined,
  now: Date = new Date(),
): string {
  if (isNullish(dateStr)) return PLACEHOLDER;
  const date = parseISO(dateStr);
  if (!isValid(date)) return PLACEHOLDER;
  const sec = Math.round((now.getTime() - date.getTime()) / 1000);
  const future = sec < 0;
  const a = Math.abs(sec);
  const [n, unit] =
    a < 60 ? [0, ""] :
    a < 3600 ? [Math.floor(a / 60), "phút"] :
    a < 86400 ? [Math.floor(a / 3600), "giờ"] :
    a < 86400 * 30 ? [Math.floor(a / 86400), "ngày"] :
    a < 86400 * 365 ? [Math.floor(a / (86400 * 30)), "tháng"] :
    [Math.floor(a / (86400 * 365)), "năm"];
  if (!unit) return future ? "sắp tới" : "vừa xong";
  return future ? `${n} ${unit} nữa` : `${n} ${unit} trước`;
}

/**
 * Format a date/time string into a readable format
 */
export function formatDateTime(
  dateStr: string | null | undefined
): string {
  if (isNullish(dateStr)) return PLACEHOLDER;
  try {
    const date = parseISO(dateStr);
    if (!isValid(date)) return PLACEHOLDER;
    return format(date, "MMM d, yyyy HH:mm");
  } catch {
    return PLACEHOLDER;
  }
}
