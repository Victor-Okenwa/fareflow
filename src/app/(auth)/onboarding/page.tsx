import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { OnboardingForm } from "@/features/authentication/components/onboarding-form";
import { getHomePathForRole } from "@/features/authentication/role-routes";
import { getCurrentAuthContext } from "@/features/authentication/session";

async function OnboardingContent() {
  const ctx = await getCurrentAuthContext();
  if (!ctx) {
    redirect("/login");
  }

  if (ctx.roles.length > 0 && ctx.activeRole) {
    redirect(getHomePathForRole(ctx.activeRole));
  }

  return <OnboardingForm fullName={ctx.user.fullName} />;
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <OnboardingContent />
    </Suspense>
  );
}
