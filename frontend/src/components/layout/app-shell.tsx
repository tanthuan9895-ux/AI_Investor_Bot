"use client";

import { AppSidebar } from "@/components/layout/app-sidebar";
import { AppHeader } from "@/components/layout/app-header";
import { useUiStore } from "@/stores/ui-store";
import { cn } from "@/lib/utils";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { sidebarCollapsed } = useUiStore();

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--bg-deepest)]">
      {/* Sidebar — fixed left */}
      <AppSidebar />

      {/* Main area */}
      <div
        className={cn(
          "relative flex flex-1 flex-col overflow-hidden transition-[margin-left] duration-200 ease-out",
        )}
      >
        {/* Header — sticky at top */}
        <AppHeader />

        {/* Page content */}
        <main className="flex-1 overflow-y-auto p-6 lg:p-6 md:p-4 max-sm:p-3">
          <div className="mx-auto max-w-[1600px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
