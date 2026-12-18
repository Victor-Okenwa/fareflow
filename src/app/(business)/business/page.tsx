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
import { StationStaffPanel } from "@/features/stations/components/station-staff-panel";
import {
  getStationOperationsSnapshot,
  getStationStaff,
} from "@/features/stations/service";
import { DEFAULT_ASSET, formatCurrencyDisplay } from "@/lib/currencies";

async function BusinessOverviewContent() {
  const ctx = await requireRoleContext(["station_cashier", "station_manager"]);
  const stationId = ctx.activeStation?.id;
  const isManager = ctx.activeRole === "station_manager";

  const [snapshot, staff] = stationId
    ? await Promise.all([
        getStationOperationsSnapshot(stationId),
        isManager ? getStationStaff(stationId) : Promise.resolve([]),
      ])
    : [null, []];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card data-tour="business-fuel-sales">
          <CardHeader className="pb-1">
            <CardDescription>Verified Fuel Sales</CardDescription>
            <CardTitle className="text-2xl font-bold text-foreground">
              {snapshot?.verifiedSalesFormatted ?? "₦0"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Net after refunds: {snapshot?.netSalesFormatted ?? "₦0"}
          </CardContent>
        </Card>

        <Card data-tour="business-fuel-sales">
          <CardHeader className="pb-1">
            <CardDescription>Registered Pumps</CardDescription>
            <CardTitle className="text-2xl font-bold text-foreground">
              {snapshot?.pumps.length ?? 0}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            QR-identified fuel dispensers
          </CardContent>
        </Card>

        <Card data-tour="business-fuel-sales">
          <CardHeader className="pb-1">
            <CardDescription>Station Refunds</CardDescription>
            <CardTitle className="text-2xl font-bold text-foreground">
              {snapshot?.refunds.length ?? 0}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Total refunded: {snapshot?.verifiedRefundedFormatted ?? "₦0"}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Incoming Pump Payments</CardTitle>
          <CardDescription>
            Real-time verified fuel payments linked to your station pumps.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!snapshot || snapshot.fuelPayments.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No pump payments recorded for this station yet.
            </p>
          ) : (
            <div className="space-y-2">
              {snapshot.fuelPayments.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2"
                >
                  <div>
                    <p className="text-xs font-medium text-foreground">
                      {tx.pump?.pumpNumber ?? "Pump"} · {tx.payer.fullName}
                    </p>
                    <p className="text-[11px] capitalize text-muted-foreground">
                      {tx.status === "succeeded" ? "Paid & Verified" : tx.status}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-foreground">
                    {formatCurrencyDisplay(tx.amount, tx.asset)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Pump Fueling &amp; Reconciliation Queue</CardTitle>
          <CardDescription>
            Tracks fuel sessions across before, during, and after dispensing.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!snapshot || snapshot.fuelTransactions.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No fuel sessions recorded yet.
            </p>
          ) : (
            <div className="space-y-2">
              {snapshot.fuelTransactions.map((ft) => (
                <div
                  key={ft.id}
                  className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2"
                >
                  <div>
                    <p className="text-xs font-medium text-foreground">
                      {ft.pump.pumpNumber} ({ft.fuelType}) · {ft.driver.fullName}
                    </p>
                    <p className="text-[11px] capitalize text-muted-foreground">
                      Lifecycle: {ft.lifecycleStatus}
                      {ft.litresDispensed ? ` · ${ft.litresDispensed}L` : ""}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-foreground">
                    {formatCurrencyDisplay(
                      ft.dispensedAmount ?? ft.expectedAmount,
                      DEFAULT_ASSET
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {isManager && stationId ? <StationStaffPanel staff={staff} /> : null}
    </div>
  );
}

export default function BusinessPage() {
  return (
    <Suspense fallback={<Skeleton className="h-56 w-full rounded-xl" />}>
      <BusinessOverviewContent />
    </Suspense>
  );
}
