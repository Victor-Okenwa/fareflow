import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { LoginForm } from "@/features/authentication/components/login-form";
import { getHomePathForRole } from "@/features/authentication/role-routes";
import { getCurrentAuthContext } from "@/features/authentication/session";

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const [params, ctx] = await Promise.all([
    searchParams,
    getCurrentAuthContext(),
  ]);

  if (ctx) {
    if (ctx.roles.length === 0 || !ctx.activeRole) {
      redirect("/onboarding");
    }
    redirect(getHomePathForRole(ctx.activeRole));
  }

  return <LoginForm nextPath={params.next} callbackError={params.error} />;
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}
