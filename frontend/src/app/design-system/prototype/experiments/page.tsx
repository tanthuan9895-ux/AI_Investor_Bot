import type { Metadata } from "next";
import { PrototypeExperiments } from "@/features/prototype/experiments";

export const metadata: Metadata = { title: "Bản mẫu · Thí nghiệm", robots: { index: false } };

export default function Page() {
  return <PrototypeExperiments />;
}
