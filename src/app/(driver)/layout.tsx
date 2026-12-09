import { Suspense, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Coins01Icon,
  FuelStationIcon,
  Notification03Icon,
} from "@hugeicons/core-free-icons";
import { RoleSwitcherMenu } from "@/components/layout/role-switcher-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { requireRoleContext } from "@/features/authentication/session";

async function DriverShell({ children }: { children: ReactNode }) {
  const ctx = await requireRoleContext(["driver"]);
  const primaryVehicle = ctx.vehicles[0] ?? null;

  const roles = ctx.roles.map((r) => ({
    id: r.id,
    role: r.role,
    stationName: r.station?.name ?? null,
  }));

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col bg-slate-50 shadow-xs">
      <header className="sticky top-0 z-20 flex items-center justify-between bg-secondary px-4 py-3 text-secondary-foreground">
        <div className="flex items-center gap-2.5">
          <Link href="/driver" className="flex items-center gap-2">
            <div className="flex size-8 items-center justify-center rounded-lg bg-white p-1">
              <Image
                src="/assets/brand/logo.svg"
                alt="FareFlow"
                width={24}
                height={20}
              />
            </div>
            <div>
              <p className="text-sm font-semibold leading-tight text-white">
                FareFlow Driver
              </p>
              <p className="text-[11px] text-slate-300">
                {primaryVehicle
                  ? `${primaryVehicle.displayCode} · ${primaryVehicle.plateNumber}`
                  : "No vehicle linked yet"}
              </p>
            </div>
          </Link>
        </div>

        <RoleSwitcherMenu
          fullName={ctx.user.fullName}
          email={ctx.user.email}
          activeRole={ctx.activeRole}
          roles={roles}
          triggerClassName="h-8 gap-1.5 rounded-full border-white/20 bg-white/10 px-3 text-xs font-medium text-white hover:bg-white/20 hover:text-white"
        />
      </header>

      <main className="flex-1 px-4 py-5 pb-24">{children}</main>

      <nav
        aria-label="Driver navigation"
        className="fixed inset-x-0 bottom-0 z-20 mx-auto grid w-full max-w-lg grid-cols-3 border-t bg-background/95 py-2 backdrop-blur-xs"
      >
        <Link
          href="/driver"
          className="flex flex-col items-center gap-1 py-1 text-[11px] font-medium text-foreground hover:text-primary"
        >
          <HugeiconsIcon
            icon={Notification03Icon}
            strokeWidth={2}
            className="size-4 text-primary"
          />
          <span>Receive Fares</span>
        </Link>
        <Link
          href="/driver/fuel"
          className="flex flex-col items-center gap-1 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
        >
          <HugeiconsIcon
            icon={FuelStationIcon}
            strokeWidth={2}
            className="size-4"
          />
          <span>Buy Fuel</span>
        </Link>
        <Link
          href="/driver/earnings"
          className="flex flex-col items-center gap-1 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
        >
          <HugeiconsIcon icon={Coins01Icon} strokeWidth={2} className="size-4" />
          <span>Earnings</span>
        </Link>
      </nav>
    </div>
  );
}

export default function DriverLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-slate-100">
      <Suspense
        fallback={
          <div className="mx-auto max-w-lg space-y-4 p-4">
            <Skeleton className="h-14 w-full rounded-xl" />
            <Skeleton className="h-44 w-full rounded-xl" />
          </div>
        }
      >
        <DriverShell>{children}</DriverShell>
      </Suspense>
    </div>
  );
}
