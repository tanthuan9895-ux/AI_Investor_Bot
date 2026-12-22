import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { DesignSystemPreview } from "@/features/design-system/preview";

export const metadata: Metadata = {
  title: "Hệ thống thiết kế (xem trước) · AI Investor Bot",
  robots: { index: false },
};

/** Internal Stage 0 preview: sample data only, not linked from the navigation. */
export default function DesignSystemPage() {
  return <DesignSystemPreview fontClass={`${GeistSans.variable} ${GeistMono.variable}`} />;
}
