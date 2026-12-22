/** Vietnamese labels for the strategy names the backend stores in English. Unknown names pass through. */

const KNOWN: { test: (n: string) => boolean; short: string; long: string }[] = [
  {
    test: (n) => /SMA\s?50/i.test(n) && /RS-1/i.test(n),
    short: "SMA50 + Short RS-1",
    long: "SMA50 theo xu hướng + Short RS-1 khi thị trường giảm",
  },
];

export function strategyShort(name: string): string {
  return KNOWN.find((k) => k.test(name))?.short ?? name;
}

export function strategyLong(name: string): string {
  return KNOWN.find((k) => k.test(name))?.long ?? name;
}
