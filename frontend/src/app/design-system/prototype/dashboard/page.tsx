import type { Metadata } from "next";
import { PrototypeDashboard } from "@/features/prototype/dashboard";

export const metadata: Metadata = { title: "Bản mẫu · Tổng quan", robots: { index: false } };

export default function Page() {
  return <PrototypeDashboard />;
}
