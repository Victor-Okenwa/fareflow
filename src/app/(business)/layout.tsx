import { Suspense, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowReloadHorizontalIcon,
  DashboardSquare02Icon,
  FuelStationIcon,
} from "@hugeicons/core-free-icons";
import { RoleSwitcherMenu } from "@/components/layout/role-switcher-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { ROLE_LABELS } from "@/features/authentication/role-routes";
import { requireRoleContext } from "@/features/authentication/session";

async function BusinessShell({ children }: { children: ReactNode }) {
  const ctx = await requireRoleContext(["station_cashier", "station_manager"]);

  const roles = ctx.roles.map((r) => ({
    id: r.id,
    role: r.role,
    stationName: r.station?.name ?? null,
  }));

  const navItems = [
    { href: "/business", label: "Overview", icon: DashboardSquare02Icon },
    { href: "/business/pumps", label: "Pumps & QR", icon: FuelStationIcon },
    {
      href: "/business/refunds",
      label: "Refunds",
      icon: ArrowReloadHorizontalIcon,
    },
  ];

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

        <nav
          aria-label="Station navigation"
          className="flex-1 space-y-1 p-3"
        >
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
            >
              <HugeiconsIcon
                icon={item.icon}
                strokeWidth={2}
                className="size-4 text-teal-400"
              />
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>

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
        <header className="sticky top-0 z-20 flex items-center justify-between border-b bg-background/95 px-4 py-3 backdrop-blur-xs sm:px-6">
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

          <RoleSwitcherMenu
            fullName={ctx.user.fullName}
            email={ctx.user.email}
            activeRole={ctx.activeRole}
            roles={roles}
          />
        </header>

        <main className="flex-1 px-4 py-5 pb-24 sm:px-6 md:pb-8">
          {children}
        </main>

        <nav
          aria-label="Mobile station navigation"
          className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t bg-background/95 py-2 backdrop-blur-xs md:hidden"
        >
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex flex-col items-center gap-1 py-1 text-[11px] font-medium text-muted-foreground hover:text-primary"
            >
              <HugeiconsIcon
                icon={item.icon}
                strokeWidth={2}
                className="size-4"
              />
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>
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
