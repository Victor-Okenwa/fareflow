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
import { db, pumps, refunds, transactions } from "@/lib/db";
import { DEFAULT_ASSET, formatCurrencyDisplay } from "@/lib/currencies";

async function BusinessOverviewContent() {
  const ctx = await requireRoleContext(["station_cashier", "station_manager"]);
  const stationId = ctx.activeStation?.id;

  const [stationTxs, stationPumps, stationRefunds] = stationId
    ? await Promise.all([
        db.query.transactions.findMany({
          where: and(
            eq(transactions.stationId, stationId),
            eq(transactions.purpose, "fuel_payment")
          ),
          orderBy: [desc(transactions.createdAt)],
          limit: 10,
          with: {
            pump: true,
            payer: true,
          },
        }),
        db.query.pumps.findMany({
          where: eq(pumps.stationId, stationId),
        }),
        db.query.refunds.findMany({
          where: eq(refunds.stationId, stationId),
        }),
      ])
    : [[], [], []];

  const verifiedSalesShannons = stationTxs
    .filter((tx) => tx.status === "succeeded")
    .reduce((sum, tx) => sum + BigInt(tx.amount), BigInt(0));

  const isManager = ctx.activeRole === "station_manager";

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Verified Fuel Sales</CardDescription>
            <CardTitle className="text-2xl font-bold text-foreground">
              {formatCurrencyDisplay(verifiedSalesShannons.toString(10), DEFAULT_ASSET)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Verified on station ledger
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Registered Pumps</CardDescription>
            <CardTitle className="text-2xl font-bold text-foreground">
              {stationPumps.length}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            QR-identified fuel dispensers
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Station Refunds</CardDescription>
            <CardTitle className="text-2xl font-bold text-foreground">
              {stationRefunds.length}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {isManager
              ? "Manager refund & staff controls active"
              : "Cashier live verification view"}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Incoming Pump Payments</CardTitle>
          <CardDescription>
            Pump-linked fuel payments and reconciliation tools will go live in
            Category 4 (M4.3–M4.4).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {stationTxs.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No pump payments recorded for this station yet.
            </p>
          ) : (
            <div className="space-y-2">
              {stationTxs.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2"
                >
                  <div>
                    <p className="text-xs font-medium text-foreground">
                      {tx.pump?.pumpNumber ?? "Pump"} · {tx.payer.fullName}
                    </p>
                    <p className="text-[11px] capitalize text-muted-foreground">
                      Status: {tx.status}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-foreground">
                    {formatCurrencyDisplay(tx.amount, tx.asset)}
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

export default function BusinessPage() {
  return (
    <Suspense fallback={<Skeleton className="h-56 w-full rounded-xl" />}>
      <BusinessOverviewContent />
    </Suspense>
  );
}
