"use client";

import { usePathname } from "next/navigation";
import { AppSidebar, MobileNav, MobileSubnav } from "@/components/layout/app-sidebar";
import { AppHeader } from "@/components/layout/app-header";

/** v2 application frame: backdrop → rounded frame → header, rail (+ sub-nav), page. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // the internal design-system preview and prototypes render their own frame
  if (pathname === "/design-system" || pathname.startsWith("/design-system/")) return <>{children}</>;

  return (
    <div className="fx">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-[10px] focus:bg-surface-2 focus:px-3 focus:py-2">
        Bỏ qua menu
      </a>
      <div className="fx-frame">
        <AppHeader />
        <div className="fx-body">
          <AppSidebar />
          <main id="main" className="fx-main">
            <MobileSubnav />
            {children}
          </main>
        </div>
      </div>
      <MobileNav />
    </div>
  );
}
