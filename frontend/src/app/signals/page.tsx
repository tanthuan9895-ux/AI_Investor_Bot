"use client";

import { Suspense } from "react";
import { SignalsView } from "@/features/signals/components/signals-view";

/** Tín hiệu: all strategy signals, plus the "Chờ duyệt" tab (formerly /approvals). */
export default function SignalsPage() {
  return (
    <Suspense>
      <SignalsView />
    </Suspense>
  );
}
