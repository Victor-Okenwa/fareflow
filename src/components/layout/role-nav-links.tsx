"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowReloadHorizontalIcon,
  Clock01Icon,
  Coins01Icon,
  DashboardSquare02Icon,
  FuelStationIcon,
  Notification03Icon,
  SmartPhone01Icon,
  UserIcon,
} from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";

type NavGroup = "passenger" | "driver" | "business";

interface NavItemDef {
  href: string;
  label: string;
  icon: typeof SmartPhone01Icon;
  exact?: boolean;
  alsoMatchPrefixes?: readonly string[];
}

const NAV_ITEMS: Record<NavGroup, readonly NavItemDef[]> = {
  passenger: [
    {
      href: "/passenger",
      label: "Pay Fare",
      icon: SmartPhone01Icon,
      exact: true,
    },
    {
      href: "/passenger/activity",
      label: "Activity",
      icon: Clock01Icon,
      alsoMatchPrefixes: ["/passenger/receipt"],
    },
    {
      href: "/passenger/account",
      label: "Account",
      icon: UserIcon,
    },
  ],
  driver: [
    {
      href: "/driver",
      label: "Receive Fares",
      icon: Notification03Icon,
      exact: true,
    },
    {
      href: "/driver/fuel",
      label: "Buy Fuel",
      icon: FuelStationIcon,
    },
    {
      href: "/driver/earnings",
      label: "Earnings",
      icon: Coins01Icon,
    },
  ],
  business: [
    {
      href: "/business",
      label: "Overview",
      icon: DashboardSquare02Icon,
      exact: true,
    },
    {
      href: "/business/pumps",
      label: "Pumps & QR",
      icon: FuelStationIcon,
    },
    {
      href: "/business/refunds",
      label: "Refunds",
      icon: ArrowReloadHorizontalIcon,
    },
  ],
};

function isNavItemActive(pathname: string, item: NavItemDef): boolean {
  if (item.exact) {
    if (pathname === item.href) return true;
  } else if (
    pathname === item.href ||
    pathname.startsWith(`${item.href}/`)
  ) {
    return true;
  }

  if (item.alsoMatchPrefixes) {
    return item.alsoMatchPrefixes.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );
  }

  return false;
}

export function MobileBottomNav({
  group,
  ariaLabel,
  className,
}: {
  group: NavGroup;
  ariaLabel: string;
  className?: string;
}) {
  const pathname = usePathname();
  const items = NAV_ITEMS[group];

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        "fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t bg-background/95 py-1.5 backdrop-blur-xs",
        className
      )}
    >
      {items.map((item) => {
        const active = isNavItemActive(pathname, item);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex flex-col items-center gap-1 py-1.5 text-[11px] transition-colors",
              active
                ? "font-semibold text-primary"
                : "font-medium text-muted-foreground hover:text-foreground"
            )}
          >
            {active ? (
              <span
                aria-hidden="true"
                className="absolute -top-1.5 h-0.5 w-8 rounded-full bg-primary"
              />
            ) : null}
            <HugeiconsIcon
              icon={item.icon}
              strokeWidth={active ? 2.25 : 2}
              className={cn("size-4", active ? "text-primary" : "")}
            />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function BusinessSidebarNav() {
  const pathname = usePathname();
  const items = NAV_ITEMS.business;

  return (
    <nav aria-label="Station navigation" className="flex-1 space-y-1 p-3">
      {items.map((item) => {
        const active = isNavItemActive(pathname, item);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs transition-colors",
              active
                ? "bg-white/15 font-semibold text-white"
                : "font-medium text-slate-300 hover:bg-white/10 hover:text-white"
            )}
          >
            <HugeiconsIcon
              icon={item.icon}
              strokeWidth={active ? 2.25 : 2}
              className={cn(
                "size-4",
                active ? "text-teal-400" : "text-slate-400"
              )}
            />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
