import { Suspense } from "react";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireRoleContext } from "@/features/authentication/session";
import { PassengerFareDiscovery } from "@/features/payments/components/passenger-fare-discovery";
import { getNearbyActiveVehicles } from "@/features/vehicles/service";
import { db, transactions } from "@/lib/db";
import { formatSmallestUnit } from "@/lib/fiber/hex";

async function PassengerHomeContent() {
  const ctx = await requireRoleContext(["passenger"]);
  const firstName = ctx.user.fullName.split(" ")[0] || "Traveler";

  const [nearbyVehicles, recentTxs] = await Promise.all([
    getNearbyActiveVehicles(),
    db.query.transactions.findMany({
      where: eq(transactions.payerUserId, ctx.user.id),
      orderBy: [desc(transactions.createdAt)],
      limit: 5,
      with: {
        vehicle: true,
        station: true,
      },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <p className="text-xs font-medium text-muted-foreground">
          Mobility Wallet
        </p>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Where to today, {firstName}?
        </h1>
      </div>

      <PassengerFareDiscovery
        vehicles={nearbyVehicles}
        currentUserId={ctx.user.id}
      />

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">
            Recent Trips &amp; Payments
          </h2>
          <Link
            href="/passenger/activity"
            className="text-xs font-medium text-primary hover:underline"
          >
            View all
          </Link>
        </div>

        {recentTxs.length === 0 ? (
          <Card>
            <CardContent className="py-6 text-center text-xs text-muted-foreground">
              No trips paid yet. Select a nearby Keke, bus, taxi, or Okada above
              to pay a fare.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {recentTxs.map((tx) => (
              <Link
                key={tx.id}
                href={`/passenger/receipt/${tx.id}`}
                className="block"
              >
                <Card className="transition-colors hover:border-primary/40">
                  <CardContent className="flex items-center justify-between py-3">
                    <div>
                      <p className="text-xs font-medium text-foreground">
                        {tx.vehicle
                          ? `${tx.vehicle.displayCode} · ${tx.vehicle.plateNumber}`
                          : tx.station?.name ?? "FareFlow Payment"}
                      </p>
                      <p className="text-[11px] capitalize text-muted-foreground">
                        {tx.status === "succeeded" ? "Paid & Verified" : tx.status}
                      </p>
                    </div>
                    <p className="text-xs font-semibold text-foreground">
                      {formatSmallestUnit(tx.amount, 8)} {tx.asset}
                    </p>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function PassengerPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-36 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
        </div>
      }
    >
      <PassengerHomeContent />
    </Suspense>
  );
}
