import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { directionLabel } from "@/lib/trading-labels";

/**
 * Trade direction, one style everywhere: neutral chip + arrow (never colour alone).
 * Violet is reserved for AI and amber for warnings, so neither marks a direction.
 */
export function DirectionChip({ direction }: { direction: string | null | undefined }) {
  const short = direction === "SHORT";
  const Icon = short ? ArrowDownRight : ArrowUpRight;
  return (
    <span className="fx-chip" title={short ? "Mô phỏng bán khống trên tài khoản giả lập" : undefined}>
      <Icon size={13} strokeWidth={ICON_STROKE} aria-hidden />
      {directionLabel(direction)}
    </span>
  );
}
