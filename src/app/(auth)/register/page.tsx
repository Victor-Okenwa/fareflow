import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { RegisterForm } from "@/features/authentication/components/register-form";
import { getHomePathForRole } from "@/features/authentication/role-routes";
import { getCurrentAuthContext } from "@/features/authentication/session";

async function RegisterContent() {
  const ctx = await getCurrentAuthContext();
  if (ctx) {
    if (ctx.roles.length === 0 || !ctx.activeRole) {
      redirect("/onboarding");
    }
    redirect(getHomePathForRole(ctx.activeRole));
  }

  return <RegisterForm />;
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[30rem] w-full rounded-xl" />}>
      <RegisterContent />
    </Suspense>
  );
}
