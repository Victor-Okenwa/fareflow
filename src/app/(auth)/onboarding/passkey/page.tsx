import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { PasskeyOnboardingCard } from "@/features/authentication/components/passkey-onboarding-card";
import { getHomePathForRole } from "@/features/authentication/role-routes";
import { getCurrentAuthContext } from "@/features/authentication/session";

async function PasskeyOnboardingContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const ctx = await getCurrentAuthContext();
  if (!ctx) {
    redirect("/login");
  }

  const params = await searchParams;
  const fallback = ctx.activeRole ? getHomePathForRole(ctx.activeRole) : "/";
  const nextHref =
    params.next && params.next.startsWith("/") ? params.next : fallback;

  return <PasskeyOnboardingCard nextHref={nextHref} />;
}

export default function PasskeyOnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 py-10">
      <Suspense fallback={<Skeleton className="h-72 w-full max-w-md rounded-xl" />}>
        <PasskeyOnboardingContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
