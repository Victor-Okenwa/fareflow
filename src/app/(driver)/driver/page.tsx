import { Suspense } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireRoleContext } from "@/features/authentication/session";
import { DriverLiveMonitor } from "@/features/transactions/components/driver-live-monitor";
import { getDriverVerifiedConfirmations } from "@/features/transactions/queries";
import { VehicleSetupDialog } from "@/features/vehicles/components/vehicle-setup-dialog";
import { getDriverVehiclesWithBeacons } from "@/features/vehicles/service";
import { formatCurrencyDisplay } from "@/lib/currencies";

async function DriverHomeContent() {
  const ctx = await requireRoleContext(["driver"]);

  const [driverVehicles, confirmations] = await Promise.all([
    getDriverVehiclesWithBeacons(ctx.user.id),
    getDriverVerifiedConfirmations({ driverUserId: ctx.user.id }),
  ]);

  const primaryVehicle = driverVehicles[0] ?? null;
  const primaryBeacon = primaryVehicle?.devices[0] ?? null;
  const primaryVehicleSummary = primaryVehicle
    ? `${primaryVehicle.displayCode} · ${primaryVehicle.plateNumber}`
    : "No vehicle registered yet";

  return (
    <div className="space-y-4">
      {!primaryVehicle ? (
        <Card className="border-primary/30 bg-primary/5">
          <CardHeader>
            <CardTitle>Register Your Vehicle</CardTitle>
            <CardDescription>
              Add your Keke, bus, taxi, or Okada so nearby passengers can match
              your short code and pay fares digitally.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <VehicleSetupDialog triggerVariant="default" />
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="flex items-center justify-between gap-3 py-3.5">
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-secondary px-2 py-0.5 font-mono text-xs font-bold text-white">
                  {primaryVehicle.displayCode}
                </span>
                <span className="font-mono text-xs font-semibold text-foreground">
                  {primaryVehicle.plateNumber}
                </span>
                {primaryBeacon ? (
                  <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                    {primaryBeacon.deviceCode}
                  </span>
                ) : null}
              </div>
              <p className="truncate text-xs text-muted-foreground">
                {primaryVehicle.routeLabel ?? "City Route"} ·{" "}
                {formatCurrencyDisplay(
                  primaryVehicle.defaultFare,
                  primaryVehicle.asset
                )}
              </p>
            </div>
            <VehicleSetupDialog
              existingVehicle={primaryVehicle}
              triggerLabel="Edit"
              triggerVariant="outline"
            />
          </CardContent>
        </Card>
      )}

      <DriverLiveMonitor
        initialTodayFormatted={confirmations.todayFormatted}
        initialTotalFormatted={confirmations.totalFormatted}
        initialTripsCount={confirmations.totalTripsCount}
        initialVerifiedFares={confirmations.verifiedFares}
        primaryVehicleSummary={primaryVehicleSummary}
      />
    </div>
  );
}

export default function DriverPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-36 w-full rounded-xl" />
          <Skeleton className="h-44 w-full rounded-xl" />
        </div>
      }
    >
      <DriverHomeContent />
    </Suspense>
  );
}
