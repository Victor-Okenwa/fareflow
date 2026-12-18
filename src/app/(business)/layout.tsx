import { Suspense, type ReactNode } from "react";
import Image from "next/image";
import {
  BusinessSidebarNav,
  MobileBottomNav,
} from "@/components/layout/role-nav-links";
import { RefreshButton } from "@/components/layout/refresh-button";
import { RoleSwitcherMenu } from "@/components/layout/role-switcher-menu";
import { RoleTour, type RoleTourStep } from "@/components/role-tour";
import { Skeleton } from "@/components/ui/skeleton";
import { ROLE_LABELS } from "@/features/authentication/role-routes";
import { requireRoleContext } from "@/features/authentication/session";

const BUSINESS_TOUR_STEPS: RoleTourStep[] = [
  {
    target: '[data-tour="business-header"]',
    title: "Live Station Operations",
    description:
      "Monitor incoming fuel payments tied to specific pumps and reconcile transactions before, during, or after dispensing.",
    side: "bottom",
    align: "start",
  },
  {
    target: '[data-tour="business-sidebar-nav"]',
    title: "Pumps & Refunds",
    description:
      "Navigate between Live Feed, Pump QR codes (e.g. FF-NHV-P1), and verified partial or full Refunds.",
    side: "right",
    align: "start",
  },
  {
    target: '[data-tour="business-fuel-sales"]',
    title: "Verified Fuel Sales",
    description:
      "Track total verified fuel sales and the net amount remaining on your balance after any issued refunds.",
    side: "bottom",
    align: "start",
  },
  {
    target: '[data-tour="business-add-cashier"]',
    title: "Add Station Cashiers",
    description:
      "Assign cashiers by email so they can view live pump payments and issue verified refunds.",
    side: "top",
    align: "start",
  },
  {
    target: '[data-tour="business-role-switcher"]',
    title: "Role & Account Menu",
    description:
      "Switch roles or sign out to test another demo account.",
    side: "bottom",
    align: "end",
  },
];

async function BusinessShell({ children }: { children: ReactNode }) {
  const ctx = await requireRoleContext(["station_cashier", "station_manager"]);

  const roles = ctx.roles.map((r) => ({
    id: r.id,
    role: r.role,
    stationName: r.station?.name ?? null,
  }));

  return (
    <div className="flex min-h-dvh flex-1 bg-slate-50">
      <aside className="hidden w-64 shrink-0 flex-col border-r bg-secondary text-secondary-foreground md:flex">
        <div className="flex items-center gap-2.5 border-b border-white/10 px-5 py-4">
          <div className="flex size-8 items-center justify-center rounded-lg bg-white p-1">
            <Image
              src="/assets/brand/logo.svg"
              alt="FareFlow"
              width={24}
              height={20}
            />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">
              FareFlow Station
            </p>
            <p className="truncate text-[11px] text-slate-300">
              {ctx.activeStation?.name ?? "No station assigned"}
            </p>
          </div>
        </div>

        <div data-tour="business-sidebar-nav">
          <BusinessSidebarNav />
        </div>

        <div className="border-t border-white/10 p-4">
          <p className="text-[11px] font-medium text-slate-300">
            {ROLE_LABELS[ctx.activeRole]}
          </p>
          <p className="truncate text-xs font-semibold text-white">
            {ctx.user.fullName}
          </p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          data-tour="business-header"
          className="sticky top-0 z-20 flex items-center justify-between border-b bg-background/95 px-4 py-3 backdrop-blur-xs sm:px-6"
        >
          <div className="flex items-center gap-2.5 md:hidden">
            <Image
              src="/assets/brand/logo.svg"
              alt="FareFlow"
              width={28}
              height={22}
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-secondary">
                {ctx.activeStation?.name ?? "FareFlow Station"}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {ROLE_LABELS[ctx.activeRole]}
              </p>
            </div>
          </div>

          <div className="hidden md:block">
            <p className="text-sm font-semibold text-foreground">
              {ctx.activeStation?.name ?? "Station Operations"}
            </p>
            <p className="text-xs text-muted-foreground">
              {ctx.activeStation?.city
                ? `${ctx.activeStation.city} · `
                : ""}
              {ROLE_LABELS[ctx.activeRole]} view
            </p>
          </div>

          <div className="flex items-center gap-2">
            <RefreshButton />
            <div data-tour="business-role-switcher">
              <RoleSwitcherMenu
                fullName={ctx.user.fullName}
                email={ctx.user.email}
                activeRole={ctx.activeRole}
                roles={roles}
              />
            </div>
          </div>
        </header>

        <main
          data-tour="business-main"
          className="flex-1 px-4 py-5 pb-24 sm:px-6 md:pb-8"
        >
          {children}
        </main>

        <div data-tour="business-nav" className="md:hidden">
          <MobileBottomNav
            group="business"
            ariaLabel="Mobile station navigation"
          />
        </div>

        <RoleTour role={ctx.activeRole} steps={BUSINESS_TOUR_STEPS} />
      </div>
    </div>
  );
}

export default function BusinessLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 p-6">
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-56 w-full rounded-xl" />
        </div>
      }
    >
      <BusinessShell>{children}</BusinessShell>
    </Suspense>
  );
}
