"use client";

import { PnlDashboard } from "@/features/owner-dashboard/pnl-dashboard";

/** Owner dashboard: trades, profit, loss, costs and net per day / month / year, per coin.
 *  Signals, system health and research views live on their own pages. */
export default function OverviewPage() {
  return <PnlDashboard />;
}
