"use client";

import { usePathname } from "next/navigation";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AppHeader } from "@/components/layout/app-header";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // the internal design-system preview renders full screen, without the app chrome
  if (pathname === "/design-system" || pathname.startsWith("/design-system/")) return <>{children}</>;

  return (
    <div className="flex h-screen overflow-hidden bg-bg">
      <AppSidebar />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <AppHeader />
        <main id="main" className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1280px] px-4 pb-16 pt-6 sm:px-6 md:pt-8 lg:px-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
