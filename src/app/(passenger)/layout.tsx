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

async function PassengerShell({ children }: { children: ReactNode }) {
  const ctx = await requireRoleContext(["passenger"]);
  const wallet = await getUserWalletBalanceSummary({ userId: ctx.user.id });

  const roles = ctx.roles.map((r) => ({
    id: r.id,
    role: r.role,
    stationName: r.station?.name ?? null,
  }));

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col bg-slate-50 shadow-xs">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b bg-background/95 px-4 py-3 backdrop-blur-xs">
        <Link href="/passenger" className="flex items-center gap-2">
          <Image
            src="/assets/brand/logo.svg"
            alt="FareFlow"
            width={30}
            height={24}
          />
          <span className="text-base font-semibold tracking-tight text-secondary">
            Fare<span className="text-primary">Flow</span>
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <HeaderWalletMenu
            balanceFormatted={formatCurrencyDisplay(
              wallet.availableShannons,
              wallet.asset
            )}
            variant="light"
            withdrawHref="/passenger"
          />
          <RoleSwitcherMenu
            fullName={ctx.user.fullName}
            email={ctx.user.email}
            activeRole={ctx.activeRole}
            roles={roles}
          />
        </div>
      </header>

      <main className="flex-1 px-4 py-5 pb-24">{children}</main>

      <MobileBottomNav
        group="passenger"
        ariaLabel="Passenger navigation"
        className="mx-auto w-full max-w-lg"
      />
    </div>
  );
}

export default function PassengerLayout({ children }: { children: ReactNode }) {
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
        <PassengerShell>{children}</PassengerShell>
      </Suspense>
    </div>
  );
}
