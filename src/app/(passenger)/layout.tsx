import { Suspense, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { HeaderWalletMenu } from "@/components/layout/header-wallet-menu";
import { MobileBottomNav } from "@/components/layout/role-nav-links";
import { RoleSwitcherMenu } from "@/components/layout/role-switcher-menu";
import { RoleTour, type RoleTourStep } from "@/components/role-tour";
import { Skeleton } from "@/components/ui/skeleton";
import { getUserPaymentSecurityStatus } from "@/features/authentication/security";
import { requireRoleContext } from "@/features/authentication/session";
import { getUserWalletBalanceSummary } from "@/features/transactions/queries";
import { formatCurrencyDisplay } from "@/lib/currencies";

const PASSENGER_TOUR_STEPS: RoleTourStep[] = [
  {
    target: '[data-tour="passenger-main"]',
    title: "Discover & Pay Rides",
    description:
      "Browse nearby vehicles, match the short code (e.g. KK-482KK) and plate number, and pay your NGN fare in seconds.",
    side: "right",
    align: "center",
  },
  {
    target: '[data-tour="passenger-scan-map"]',
    title: "Map, List & Scan",
    description:
      "Switch between Map and List views anytime, and tap Scan to find nearby vehicles broadcasting beacons.",
    side: "bottom",
    align: "end",
  },
  {
    target: '[data-tour="passenger-wallet"]',
    title: "Your Wallet Balance",
    description:
      "Check your available NGN balance, top up for demo rides, or manage withdrawals from here.",
    side: "bottom",
    align: "end",
  },
  {
    target: 'nav[aria-label="Passenger navigation"]',
    title: "Activity & Receipts",
    description:
      "Switch between Ride Discovery, your Payment Activity/Receipts, and Account settings.",
    side: "top",
    align: "center",
  },
  {
    target: '[data-tour="passenger-role-switcher"]',
    title: "Switch Roles Anytime",
    description:
      "If your account holds multiple roles (like Driver or Station Staff), switch workspaces here.",
    side: "bottom",
    align: "end",
  },
];

async function PassengerShell({ children }: { children: ReactNode }) {
  const ctx = await requireRoleContext(["passenger"]);
  const [wallet, security] = await Promise.all([
    getUserWalletBalanceSummary({ userId: ctx.user.id }),
    getUserPaymentSecurityStatus(ctx.user.id),
  ]);
  const hasPasskey = security.passkeys.length > 0;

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
          <div data-tour="passenger-wallet">
            <HeaderWalletMenu
              balanceFormatted={formatCurrencyDisplay(
                wallet.availableShannons,
                wallet.asset
              )}
              variant="light"
              withdrawHref="/passenger"
            />
          </div>
          <div data-tour="passenger-role-switcher">
            <RoleSwitcherMenu
              fullName={ctx.user.fullName}
              email={ctx.user.email}
              activeRole={ctx.activeRole}
              roles={roles}
            />
          </div>
        </div>
      </header>

      {!hasPasskey ? (
        <div className="border-b border-amber-500/30 bg-amber-50 px-4 py-2 text-xs text-amber-950">
          <div className="flex items-center justify-between gap-2">
            <span>
              Set up a Passkey on your account for easier, one-tap payments.
            </span>
            <Link
              href="/passenger/account"
              className="shrink-0 font-semibold text-primary underline underline-offset-2"
            >
              Set up
            </Link>
          </div>
        </div>
      ) : null}

      <main data-tour="passenger-main" className="flex-1 px-4 py-5 pb-24">
        {children}
      </main>

      <div data-tour="passenger-nav">
        <MobileBottomNav
          group="passenger"
          ariaLabel="Passenger navigation"
          className="mx-auto w-full max-w-lg"
        />
      </div>

      <RoleTour role="passenger" steps={PASSENGER_TOUR_STEPS} />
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
