/** Brand mark: a rising step line in a rounded square; the violet point is the AI accent. */
export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role="img" aria-label="AI Investor Bot" className={className}>
      <rect x="0.5" y="0.5" width="31" height="31" rx="8.5" fill="#151a23" stroke="rgba(161,167,179,0.18)" />
      <path d="M8 21.5 13.5 16l4 3.5L24 11" fill="none" stroke="#668cff" strokeWidth="2.25"
        strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24" cy="11" r="2.25" fill="#9b87f5" />
    </svg>
  );
}

export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      <div className="leading-tight">
        <div className="text-[14px] font-semibold text-fg">AI Investor</div>
        <div className="text-caption text-fg-3">Giao dịch giả lập</div>
      </div>
    </div>
  );
}
