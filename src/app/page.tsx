import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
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
          className="inline-flex h-11 items-center justify-center rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground shadow-xs transition-colors hover:bg-primary/90"
        >
          {label}
        </Link>
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-xs flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
      <Link
        href="/login"
        className="inline-flex h-11 items-center justify-center rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground shadow-xs transition-colors hover:bg-primary/90"
      >
        Sign In
      </Link>
      <Link
        href="/register"
        className="inline-flex h-11 items-center justify-center rounded-md border border-border bg-background px-6 text-sm font-medium text-foreground shadow-xs transition-colors hover:bg-muted"
      >
        Create Account
      </Link>
    </div>
  );
}

export default function Home() {
  return (
    <main className="flex min-h-dvh flex-1 flex-col items-center justify-center bg-slate-50 px-6 text-center">
      <div className="flex w-full max-w-md flex-col items-center gap-6">
        <div className="flex flex-col items-center gap-3">
          <Image
            src="/assets/brand/logo.svg"
            alt="FareFlow logo"
            width={60}
            height={48}
            priority
          />
          <div className="space-y-1.5">
            <h1 className="text-3xl font-semibold tracking-tight text-secondary">
              Fare<span className="text-primary">Flow</span>
            </h1>
            <p className="text-sm font-medium text-muted-foreground">
              Movement made effortless.
            </p>
            <p className="mx-auto max-w-sm text-xs/relaxed text-muted-foreground">
              Fast, verifiable digital payments for passengers, commercial
              drivers, and filling stations.
            </p>
          </div>
        </div>

        <Suspense fallback={<Skeleton className="h-11 w-48 rounded-md" />}>
          <HomeAuthActions />
        </Suspense>

        <Link
          href="/api/fiber/status"
          className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-primary hover:underline"
        >
          Payment Network Status
        </Link>
      </div>
    </main>
  );
}
