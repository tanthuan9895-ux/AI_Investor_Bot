import {
  formatDistanceToNowStrict,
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
 * Format relative time: "2m ago", "1h ago", "3d ago"
 */
export function formatRelativeTime(
  dateStr: string | null | undefined
): string {
  if (isNullish(dateStr)) return PLACEHOLDER;
  try {
    const date = parseISO(dateStr);
    if (!isValid(date)) return PLACEHOLDER;
    const distance = formatDistanceToNowStrict(date, { addSuffix: true });
    // Shorten common patterns
    return distance
      .replace(/ seconds?/, "s")
      .replace(/ minutes?/, "m")
      .replace(/ hours?/, "h")
      .replace(/ days?/, "d")
      .replace(/ months?/, "mo")
      .replace(/ years?/, "y");
  } catch {
    return PLACEHOLDER;
  }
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
