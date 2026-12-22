/** Original decorative mark for the AI card: tilted orbits around a core. Purely visual, aria-hidden. */
export function OrbitArt({ className }: { className?: string }) {
  const rings = [0, 30, 60, 90, 120, 150];
  return (
    <svg viewBox="0 0 260 220" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="fx-orbit" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.85" />
          <stop offset="45%" stopColor="#9aa2ff" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#4b56c8" stopOpacity="0.15" />
        </linearGradient>
        <radialGradient id="fx-core" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#c9ceff" stopOpacity="0.9" />
          <stop offset="55%" stopColor="#6f7aff" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#6f7aff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="130" cy="110" r="70" fill="url(#fx-core)" opacity="0.55" />
      <g transform="translate(130 110)" fill="none" stroke="url(#fx-orbit)">
        {rings.map((deg, i) => (
          <ellipse
            key={deg}
            rx={96 - i * 4}
            ry={34 + i * 3}
            transform={`rotate(${deg})`}
            strokeWidth={i % 2 ? 1 : 1.75}
            opacity={0.9 - i * 0.08}
          />
        ))}
      </g>
      <circle cx="130" cy="110" r="5" fill="#ffffff" />
      <circle cx="214" cy="86" r="3" fill="#ffffff" opacity="0.85" />
      <circle cx="70" cy="160" r="2.5" fill="#c9ceff" opacity="0.8" />
    </svg>
  );
}
