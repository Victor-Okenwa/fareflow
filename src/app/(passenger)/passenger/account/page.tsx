import { Suspense } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AccountSecurityPanel } from "@/features/authentication/components/account-security-panel";
import { ROLE_LABELS } from "@/features/authentication/role-routes";
import { getUserPaymentSecurityStatus } from "@/features/authentication/security";
import { requireRoleContext } from "@/features/authentication/session";

async function PassengerAccountContent() {
  const ctx = await requireRoleContext(["passenger"]);
  const security = await getUserPaymentSecurityStatus(ctx.user.id);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-foreground">Account</h1>
        <p className="text-xs text-muted-foreground">
          Your FareFlow profile and enabled roles.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{ctx.user.fullName}</CardTitle>
          <CardDescription>
            {ctx.user.email ?? ctx.user.phone ?? "Signed-in FareFlow user"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Phone</span>
            <span className="font-medium text-foreground">
              {ctx.user.phone ?? "Not added"}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Enabled Roles</span>
            <span className="font-medium text-foreground">
              {ctx.roles.map((r) => ROLE_LABELS[r.role]).join(", ")}
            </span>
          </div>
        </CardContent>
      </Card>

      <AccountSecurityPanel
        fullName={ctx.user.fullName}
        hasPin={security.hasPin}
        passkeys={security.passkeys}
      />
    </div>
  );
}

export default function PassengerAccountPage() {
  return (
    <Suspense fallback={<Skeleton className="h-40 w-full rounded-xl" />}>
      <PassengerAccountContent />
    </Suspense>
  );
}
