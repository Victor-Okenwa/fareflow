import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowRight01Icon,
  Car01Icon,
  CheckmarkCircle02Icon,
  FuelStationIcon,
  Notification03Icon,
  SmartPhone01Icon,
} from "@hugeicons/core-free-icons";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getHomePathForRole,
  ROLE_LABELS,
} from "@/features/authentication/role-routes";
import { getCurrentAuthContext } from "@/features/authentication/session";

async function HomeAuthActions() {
  const ctx = await getCurrentAuthContext();

  if (ctx) {
    const targetHref =
      ctx.roles.length === 0 || !ctx.activeRole
        ? "/onboarding"
        : getHomePathForRole(ctx.activeRole);
    const label =
      ctx.roles.length === 0 || !ctx.activeRole
        ? "Finish Account Setup"
        : `Continue as ${ROLE_LABELS[ctx.activeRole]}`;

    return (
      <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
        <Link
          href={targetHref}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary to-teal-500 px-7 text-sm font-semibold text-white shadow-lg shadow-primary/25 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl"
        >
          <span>{label}</span>
          <HugeiconsIcon
            icon={ArrowRight01Icon}
            strokeWidth={2.2}
            className="size-4"
          />
        </Link>
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-xs flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
      <Link
        href="/login"
        className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary to-teal-500 px-7 text-sm font-semibold text-white shadow-lg shadow-primary/25 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl"
      >
        <span>Sign In</span>
        <HugeiconsIcon
          icon={ArrowRight01Icon}
          strokeWidth={2.2}
          className="size-4"
        />
      </Link>
      <Link
        href="/register"
        className="inline-flex h-12 items-center justify-center rounded-xl border border-white/20 bg-white/10 px-7 text-sm font-semibold text-white backdrop-blur-xs transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/20"
      >
        Create Account
      </Link>
    </div>
  );
}

const ROLE_CARDS = [
  {
    title: "Passengers",
    description:
      "Discover nearby vehicles on list or map, confirm the short code and plate, and pay exact NGN fares in seconds without hunting for cash.",
    icon: SmartPhone01Icon,
    accent: "from-primary/15 to-blue-500/5 border-primary/20",
    iconColor: "text-primary",
  },
  {
    title: "Commercial Drivers",
    description:
      "Receive instant, server-verified fare alerts with audible chimes and a vehicle beacon—no more fake transfer screenshots—and pay for fuel at partner stations.",
    icon: Car01Icon,
    accent: "from-teal-500/15 to-emerald-500/5 border-teal-500/20",
    iconColor: "text-teal-600",
  },
  {
    title: "Filling Stations",
    description:
      "Tie every payment to an exact fuel pump QR code, track before/during/after dispensing, and issue verified partial or full refunds.",
    icon: FuelStationIcon,
    accent: "from-slate-900/10 to-slate-700/5 border-slate-300",
    iconColor: "text-secondary",
  },
] as const;

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col bg-slate-50 text-foreground">
      {/* Gradient Hero */}
      <section className="relative flex flex-col overflow-hidden bg-gradient-to-br from-slate-950 via-secondary to-blue-950 px-6 pb-16 pt-12 h-screen text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-primary/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 right-8 h-64 w-64 rounded-full bg-teal-500/20 blur-3xl"
        />

        <div className="relative mx-auto my-auto flex max-w-4xl flex-col items-center text-center animate-in fade-in slide-in-from-bottom-4 duration-700">
          {/* <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs font-medium text-teal-300 backdrop-blur-xs">
            <span className="size-2 animate-pulse rounded-full bg-teal-400" />
            <span>Instant Mobility &amp; Station Payments</span>
          </div> */}

          <div className="mb-4 flex items-center gap-3">
            <div className="rounded-2xl bg-white p-2 shadow-lg">
              <Image
                src="/assets/brand/logo.svg"
                alt="FareFlow logo"
                width={44}
                height={36}
                priority
              />
            </div>
            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
              Fare
              <span className="bg-gradient-to-r from-blue-400 to-teal-300 bg-clip-text text-transparent">
                Flow
              </span>
            </h1>
          </div>

          <p className="text-base font-medium text-teal-300 sm:text-lg">
            Movement made effortless.
          </p>

          <p className="mt-3 max-w-2xl text-sm/relaxed text-slate-300 sm:text-base/relaxed">
            Built for everyday transport—connecting passengers, Keke &amp; bus
            drivers, and filling stations with fast, verifiable NGN payments
            that eliminate cash shortages, delayed transfers, and fake alerts.
          </p>

          <div className="mt-8 flex w-full flex-col items-center gap-4">
            <Suspense
              fallback={
                <Skeleton className="h-12 w-52 rounded-xl bg-white/15" />
              }
            >
              <HomeAuthActions />
            </Suspense>

            <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-medium text-slate-300">
              <Link
                href="/api/fiber/status"
                className="underline-offset-4 transition-colors hover:text-teal-300 hover:underline"
              >
                View Payment Network Status
              </Link>
              <span aria-hidden="true" className="text-white/30">
                •
              </span>
              <Link
                href="/live-vs-simulated"
                className="underline-offset-4 transition-colors hover:text-teal-300 hover:underline"
              >
                Live vs. Simulated
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Role Experiences */}
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-12 px-6 py-12">
        <section className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
          <div className="text-center">
            <h2 className="text-2xl font-bold tracking-tight text-secondary">
              One Ecosystem, Tailored for Every Role
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Switch seamlessly between Passenger, Driver, and Station Manager
              from one account.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {ROLE_CARDS.map((card) => (
              <div
                key={card.title}
                className={`rounded-2xl border bg-gradient-to-br ${card.accent} p-5 shadow-xs transition-all duration-200 hover:-translate-y-1 hover:shadow-md`}
              >
                <div className="mb-3 inline-flex size-10 items-center justify-center rounded-xl bg-white shadow-xs">
                  <HugeiconsIcon
                    icon={card.icon}
                    strokeWidth={2}
                    className={`size-5 ${card.iconColor}`}
                  />
                </div>
                <h3 className="text-base font-semibold text-secondary">
                  {card.title}
                </h3>
                <p className="mt-1.5 text-xs/relaxed text-muted-foreground">
                  {card.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* How It Works */}
        <section className="rounded-2xl border bg-white p-6 shadow-xs sm:p-8">
          <h2 className="text-center text-lg font-semibold text-secondary">
            How FareFlow Works
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-3">
            <div className="flex items-start gap-3">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                1
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">
                  Discover &amp; Match
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Pick a nearby vehicle by its short code and plate number, or
                  scan a filling station pump QR code.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-teal-500/10 text-xs font-bold text-teal-600">
                <HugeiconsIcon
                  icon={CheckmarkCircle02Icon}
                  strokeWidth={2}
                  className="size-4"
                />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">
                  Pay &amp; Verify
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Payments settle over Fiber Network and are verified on the
                  server before any receipt is issued.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary/10 text-xs font-bold text-secondary">
                <HugeiconsIcon
                  icon={Notification03Icon}
                  strokeWidth={2}
                  className="size-4"
                />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">
                  Instant Confirmation
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Drivers receive an instant chime and beacon alert; stations
                  reconcile every pump automatically.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
