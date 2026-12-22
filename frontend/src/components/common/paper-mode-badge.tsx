import { cn } from "@/lib/utils";

/** The one PAPER badge: always visible in the header. */
export function PaperModeBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-[22px] flex-none items-center rounded-full bg-warn-soft px-2 text-[12px] font-semibold tracking-[0.04em] text-warn",
        className,
      )}
      title="Giao dịch giả lập: tiền ảo, không có lệnh thật nào được gửi lên sàn"
    >
      PAPER
    </span>
  );
}
