import { Suspense } from "react";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireRoleContext } from "@/features/authentication/session";
import { DriverFuelFlow } from "@/features/pumps/components/driver-fuel-flow";
import { getActiveStationsWithPumps } from "@/features/stations/service";
import { db, fuelTransactions } from "@/lib/db";
import { DEFAULT_ASSET, formatCurrencyDisplay } from "@/lib/currencies";

async function DriverFuelContent() {
  const ctx = await requireRoleContext(["driver"]);

  const [stations, items] = await Promise.all([
    getActiveStationsWithPumps(),
    db.query.fuelTransactions.findMany({
      where: eq(fuelTransactions.driverUserId, ctx.user.id),
      orderBy: [desc(fuelTransactions.createdAt)],
      limit: 15,
      with: {
        station: true,
        pump: true,
      },
    }),
  ]);

  return (
    <div className="space-y-6">
      <DriverFuelFlow stations={stations} />

      <section className="space-y-2.5">
        <h2 className="text-sm font-semibold text-foreground">
          Recent Fuel Payments
        </h2>
        {items.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-xs text-muted-foreground">
              No fuel payments recorded yet.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {items.map((fuelTx) => {
              const card = (
                <Card className="transition-colors hover:border-primary/40">
                  <CardContent className="flex items-center justify-between py-3">
                    <div>
                      <p className="text-xs font-medium text-foreground">
                        {fuelTx.station.name} · {fuelTx.pump.pumpNumber}
                      </p>
                      <p className="text-[11px] capitalize text-muted-foreground">
                        {fuelTx.fuelType} · {fuelTx.lifecycleStatus}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-foreground">
                      {formatCurrencyDisplay(
                        fuelTx.dispensedAmount ?? fuelTx.expectedAmount,
                        DEFAULT_ASSET
                      )}
                    </span>
                  </CardContent>
                </Card>
              );

              return fuelTx.transactionId ? (
                <Link
                  key={fuelTx.id}
                  href={`/passenger/receipt/${fuelTx.transactionId}`}
                  className="block"
                >
                  {card}
                </Link>
              ) : (
                <div key={fuelTx.id}>{card}</div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default function DriverFuelPage() {
  return (
    <Suspense fallback={<Skeleton className="h-44 w-full rounded-xl" />}>
      <DriverFuelContent />
    </Suspense>
  );
}
