import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/** Custom text sizes from tailwind.config.ts, so they are not mistaken for text colours. */
const FONT_SIZES = [
  "display", "hero", "page", "section", "metric", "body", "small", "label", "caption",
  "page-title", "section-title", "body-sm", "metadata", "fin-value",
];

const twMerge = extendTailwindMerge({
  extend: { classGroups: { "font-size": [{ text: FONT_SIZES }] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
