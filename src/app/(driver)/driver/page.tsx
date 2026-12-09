import { Suspense } from "react";
import { and, desc, eq } from "drizzle-orm";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireRoleContext } from "@/features/authentication/session";
import { db, transactions } from "@/lib/db";
import { formatSmallestUnit } from "@/lib/fiber/hex";

async function DriverHomeContent() {
  const ctx = await requireRoleContext(["driver"]);
  const primaryVehicle = ctx.vehicles[0] ?? null;

  const incomingFares = await db.query.transactions.findMany({
    where: and(
      eq(transactions.recipientUserId, ctx.user.id),
      eq(transactions.status, "succeeded")
    ),
    orderBy: [desc(transactions.verifiedAt)],
    limit: 10,
    with: {
      payer: true,
    },
  });

  const totalShannons = incomingFares.reduce(
    (sum, tx) => sum + BigInt(tx.amount),
    BigInt(0)
  );

  return (
    <div className="space-y-5">
      <Card className="border-secondary/10 bg-secondary text-secondary-foreground shadow-sm">
        <CardHeader className="pb-2">
          <CardDescription className="text-slate-300">
            Verified Earnings
          </CardDescription>
          <CardTitle className="text-3xl font-bold tracking-tight text-white">
            {formatSmallestUnit(totalShannons.toString(10), 8)} CKB
          </CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-between text-xs text-slate-300">
          <span>
            {primaryVehicle
              ? `${primaryVehicle.vehicleType.toUpperCase()} · ${primaryVehicle.displayCode} (${primaryVehicle.plateNumber})`
              : "Register your vehicle in Category 4 (M4.2)"}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-500/20 px-2.5 py-0.5 text-[11px] font-medium text-teal-300">
            <span className="size-1.5 rounded-full bg-teal-400" />
            Ready
          </span>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Live Payment Confirmation</CardTitle>
          <CardDescription>
            Audible + visual fare alerts and Wokwi beacon sync will stream
            here automatically in Category 4 (M4.2) &amp; Category 5.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {incomingFares.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No verified passenger fares received yet. You never have to trust
              unverified transfer screenshots—only confirmed payments appear
              here.
            </p>
          ) : (
            <div className="space-y-2">
              {incomingFares.slice(0, 5).map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2"
                >
                  <div>
                    <p className="text-xs font-medium text-foreground">
                      {tx.payer.fullName}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Verified fare
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-teal-700">
                    +{formatSmallestUnit(tx.amount, 8)} {tx.asset}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function DriverPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-32 w-full rounded-xl" />
          <Skeleton className="h-44 w-full rounded-xl" />
        </div>
      }
    >
      <DriverHomeContent />
    </Suspense>
  );
}
