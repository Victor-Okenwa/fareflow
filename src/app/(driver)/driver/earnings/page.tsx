import { Suspense } from "react";
import Link from "next/link";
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
import { getDriverVerifiedConfirmations } from "@/features/transactions/queries";
import { VehicleSetupDialog } from "@/features/vehicles/components/vehicle-setup-dialog";
import { getDriverVehiclesWithBeacons } from "@/features/vehicles/service";
import { db, transactions } from "@/lib/db";
import { formatSmallestUnit } from "@/lib/fiber/hex";

async function DriverEarningsContent() {
  const ctx = await requireRoleContext(["driver"]);

  const [driverVehicles, confirmations, allIncoming] = await Promise.all([
    getDriverVehiclesWithBeacons(ctx.user.id),
    getDriverVerifiedConfirmations({ driverUserId: ctx.user.id }),
    db.query.transactions.findMany({
      where: eq(transactions.recipientUserId, ctx.user.id),
      orderBy: [desc(transactions.createdAt)],
      limit: 30,
      with: {
        payer: true,
        vehicle: true,
      },
    }),
  ]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Today</CardDescription>
            <CardTitle className="text-xl font-bold text-foreground">
              {confirmations.todayFormatted} CKB
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardDescription>All-Time ({confirmations.totalTripsCount})</CardDescription>
            <CardTitle className="text-xl font-bold text-foreground">
              {confirmations.totalFormatted} CKB
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle>Registered Enugu Vehicles</CardTitle>
            <CardDescription>
              Manage your vehicles and simulated BLE discovery beacons.
            </CardDescription>
          </div>
          <VehicleSetupDialog
            triggerLabel="Add Vehicle"
            triggerVariant="outline"
          />
        </CardHeader>
        <CardContent className="space-y-2.5">
          {driverVehicles.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No vehicles registered yet.
            </p>
          ) : (
            driverVehicles.map((vehicle) => (
              <div
                key={vehicle.id}
                className="flex items-center justify-between gap-2 rounded-lg border bg-muted/40 p-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-secondary px-2 py-0.5 font-mono text-xs font-bold text-white">
                      {vehicle.displayCode}
                    </span>
                    <span className="font-mono text-xs font-semibold text-foreground">
                      {vehicle.plateNumber}
                    </span>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {vehicle.routeLabel} ·{" "}
                    {formatSmallestUnit(vehicle.defaultFare, 8)} {vehicle.asset}
                  </p>
                  {vehicle.devices[0] ? (
                    <p className="font-mono text-[10px] text-muted-foreground">
                      Beacon: {vehicle.devices[0].deviceCode} (simulated)
                    </p>
                  ) : null}
                </div>
                <VehicleSetupDialog
                  existingVehicle={vehicle}
                  triggerLabel="Edit"
                  triggerVariant="outline"
                />
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <section className="space-y-2.5">
        <h2 className="text-sm font-semibold text-foreground">
          Incoming Fare Ledger
        </h2>

        {allIncoming.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-xs text-muted-foreground">
              Your incoming fare history is empty.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {allIncoming.map((tx) => (
              <Link
                key={tx.id}
                href={`/passenger/receipt/${tx.id}`}
                className="block"
              >
                <Card className="transition-colors hover:border-primary/40">
                  <CardContent className="flex items-center justify-between py-3">
                    <div>
                      <p className="text-xs font-medium text-foreground">
                        From {tx.payer.fullName}
                        {tx.vehicle ? ` · ${tx.vehicle.displayCode}` : ""}
                      </p>
                      <p className="text-[11px] capitalize text-muted-foreground">
                        {tx.status === "succeeded"
                          ? "Paid & Verified"
                          : tx.status}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-foreground">
                      {formatSmallestUnit(tx.amount, 8)} {tx.asset}
                    </span>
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

export default function DriverEarningsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-44 w-full rounded-xl" />}>
      <DriverEarningsContent />
    </Suspense>
  );
}
