import { Suspense, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { HeaderWalletMenu } from "@/components/layout/header-wallet-menu";
import { MobileBottomNav } from "@/components/layout/role-nav-links";
import { RoleSwitcherMenu } from "@/components/layout/role-switcher-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { requireRoleContext } from "@/features/authentication/session";
import { getUserWalletBalanceSummary } from "@/features/transactions/queries";
import { formatCurrencyDisplay } from "@/lib/currencies";

async function DriverShell({ children }: { children: ReactNode }) {
  const [ctx, wallet] = await Promise.all([
    requireRoleContext(["driver"]),
    (async () => null)(),
  ]);
  void wallet;
  const walletSummary = await getUserWalletBalanceSummary({
    userId: ctx.user.id,
  });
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

        <div className="flex items-center gap-2">
          <HeaderWalletMenu
            balanceFormatted={formatCurrencyDisplay(
              walletSummary.availableShannons,
              walletSummary.asset
            )}
            variant="dark"
            withdrawHref="/driver/earnings"
          />
          <RoleSwitcherMenu
            fullName={ctx.user.fullName}
            email={ctx.user.email}
            activeRole={ctx.activeRole}
            roles={roles}
            triggerClassName="h-8 gap-1.5 rounded-full border-white/20 bg-white/10 px-3 text-xs font-medium text-white hover:bg-white/20 hover:text-white"
          />
        </div>
      </header>

      <main className="flex-1 px-4 py-5 pb-24">{children}</main>

      <MobileBottomNav
        group="driver"
        ariaLabel="Driver navigation"
        className="mx-auto w-full max-w-lg"
      />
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
