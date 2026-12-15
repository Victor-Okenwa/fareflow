"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDown01Icon,
  ArrowDownLeft01Icon,
  ArrowUpRight01Icon,
  RefreshIcon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";

export function HeaderWalletMenu({
  balanceFormatted,
  variant = "light",
  withdrawHref = "/passenger",
}: {
  balanceFormatted: string;
  variant?: "light" | "dark";
  withdrawHref?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  function handleRefresh() {
    setIsRefreshing(true);
    router.refresh();
    window.setTimeout(() => setIsRefreshing(false), 600);
  }

  React.useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleOutside);
    }
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className={cn(
          "inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold transition-colors",
          variant === "dark"
            ? "border-white/20 bg-white/10 text-white hover:bg-white/20"
            : "border-border bg-muted/60 text-foreground hover:bg-muted"
        )}
      >
        <HugeiconsIcon
          icon={Wallet01Icon}
          strokeWidth={2}
          className={cn(
            "size-3.5",
            variant === "dark" ? "text-teal-400" : "text-primary"
          )}
        />
        <span className="font-mono">{balanceFormatted}</span>
        <HugeiconsIcon
          icon={ArrowDown01Icon}
          strokeWidth={2}
          className="size-3 opacity-70"
        />
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute right-0 z-40 mt-2 w-48 rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-lg"
        >
          <div className="mb-1 flex items-center justify-between px-2.5 py-1.5">
            <div>
              <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                Wallet Balance
              </p>
              <p className="font-mono text-sm font-bold text-foreground">
                {balanceFormatted}
              </p>
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              aria-label="Refresh balance"
              title="Refresh balance"
              className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <HugeiconsIcon
                icon={RefreshIcon}
                strokeWidth={2}
                className={cn("size-3.5", isRefreshing && "animate-spin")}
              />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-1">
            <Link
              href="/passenger"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-lg bg-primary px-2.5 py-2 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              <HugeiconsIcon
                icon={ArrowDownLeft01Icon}
                strokeWidth={2.2}
                className="size-3.5"
              />
              <span>Top Up</span>
            </Link>
            <Link
              href={withdrawHref}
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-lg border bg-background px-2.5 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <HugeiconsIcon
                icon={ArrowUpRight01Icon}
                strokeWidth={2.2}
                className="size-3.5"
              />
              <span>Withdraw</span>
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
