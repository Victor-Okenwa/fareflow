import { Suspense, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Clock01Icon,
  SmartPhone01Icon,
  UserIcon,
} from "@hugeicons/core-free-icons";
import { RoleSwitcherMenu } from "@/components/layout/role-switcher-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { requireRoleContext } from "@/features/authentication/session";

async function PassengerShell({ children }: { children: ReactNode }) {
  const ctx = await requireRoleContext(["passenger"]);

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

        <RoleSwitcherMenu
          fullName={ctx.user.fullName}
          email={ctx.user.email}
          activeRole={ctx.activeRole}
          roles={roles}
        />
      </header>

      <main className="flex-1 px-4 py-5 pb-24">{children}</main>

      <nav
        aria-label="Passenger navigation"
        className="fixed inset-x-0 bottom-0 z-20 mx-auto grid w-full max-w-lg grid-cols-3 border-t bg-background/95 py-2 backdrop-blur-xs"
      >
        <Link
          href="/passenger"
          className="flex flex-col items-center gap-1 py-1 text-[11px] font-medium text-foreground hover:text-primary"
        >
          <HugeiconsIcon
            icon={SmartPhone01Icon}
            strokeWidth={2}
            className="size-4 text-primary"
          />
          <span>Pay Fare</span>
        </Link>
        <Link
          href="/passenger/activity"
          className="flex flex-col items-center gap-1 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
        >
          <HugeiconsIcon icon={Clock01Icon} strokeWidth={2} className="size-4" />
          <span>Activity</span>
        </Link>
        <Link
          href="/passenger/account"
          className="flex flex-col items-center gap-1 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
        >
          <HugeiconsIcon icon={UserIcon} strokeWidth={2} className="size-4" />
          <span>Account</span>
        </Link>
      </nav>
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
