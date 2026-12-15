import { Suspense } from "react";
import { desc, eq } from "drizzle-orm";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireRoleContext } from "@/features/authentication/session";
import { db, fuelTransactions } from "@/lib/db";
import { DEFAULT_ASSET, formatCurrencyDisplay } from "@/lib/currencies";

async function DriverFuelContent() {
  const ctx = await requireRoleContext(["driver"]);

  const items = await db.query.fuelTransactions.findMany({
    where: eq(fuelTransactions.driverUserId, ctx.user.id),
    orderBy: [desc(fuelTransactions.createdAt)],
    limit: 15,
    with: {
      station: true,
      pump: true,
    },
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Pay for Fuel at Partner Stations</CardTitle>
          <CardDescription>
            Pump QR scanning and direct fuel payments arrive in Category 4
            (M4.3).
          </CardDescription>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground">
          Identify a pump by its QR code (e.g.{" "}
          <span className="font-mono font-medium text-foreground">
            FF-NHV-P1
          </span>
          ) and pay before, during, or after fueling.
        </CardContent>
      </Card>

      {items.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-xs text-muted-foreground">
            No fuel payments recorded yet.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {items.map((fuelTx) => (
            <Card key={fuelTx.id}>
              <CardContent className="flex items-center justify-between py-3">
                <div>
                  <p className="text-xs font-medium text-foreground">
                    {fuelTx.station.name} · {fuelTx.pump.pumpNumber}
                  </p>
                  <p className="text-[11px] capitalize text-muted-foreground">
                    {fuelTx.fuelType} · {fuelTx.lifecycleStatus}
                  </p>
                </div>
                <span className="text-xs font-semibold text-foreground">
                  {formatCurrencyDisplay(fuelTx.expectedAmount, DEFAULT_ASSET)}
                </span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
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
