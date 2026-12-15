import { Suspense } from "react";
import { and, desc, eq, isNotNull, ne } from "drizzle-orm";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireRoleContext } from "@/features/authentication/session";
import { IssueRefundDialog } from "@/features/refunds/components/issue-refund-dialog";
import { db, refunds, transactions } from "@/lib/db";
import { formatCurrencyDisplay } from "@/lib/currencies";

async function BusinessRefundsContent() {
  const ctx = await requireRoleContext(["station_cashier", "station_manager"]);
  const stationId = ctx.activeStation?.id;

  const [verifiedPayments, stationRefunds] = stationId
    ? await Promise.all([
        db.query.transactions.findMany({
          where: and(
            eq(transactions.stationId, stationId),
            eq(transactions.purpose, "fuel_payment"),
            eq(transactions.status, "succeeded"),
            isNotNull(transactions.verifiedAt)
          ),
          orderBy: [desc(transactions.verifiedAt)],
          limit: 20,
          with: {
            payer: { columns: { id: true, fullName: true } },
            pump: true,
            fuelTransaction: true,
          },
        }),
        db.query.refunds.findMany({
          where: eq(refunds.stationId, stationId),
          orderBy: [desc(refunds.createdAt)],
          limit: 30,
        }),
      ])
    : [[], []];

  const refundedByTx = new Map<string, bigint>();
  for (const r of stationRefunds) {
    if (r.status !== "failed") {
      refundedByTx.set(
        r.originalTransactionId,
        (refundedByTx.get(r.originalTransactionId) ?? 0n) + BigInt(r.amount)
      );
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Eligible Pump Payments for Refund</CardTitle>
          <CardDescription>
            Issue partial or full return payments. Remaining refundable balance is
            strictly enforced on the server.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {verifiedPayments.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No verified fuel payments available to refund yet.
            </p>
          ) : (
            verifiedPayments.map((tx) => {
              const originalBig = BigInt(tx.amount);
              const refundedBig = refundedByTx.get(tx.id) ?? 0n;
              const remainingBig =
                originalBig > refundedBig ? originalBig - refundedBig : 0n;

              return (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 rounded-lg border bg-muted/40 p-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-medium text-foreground">
                      {tx.payer.fullName} · {tx.pump?.pumpNumber ?? "Pump"}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Paid: {formatCurrencyDisplay(tx.amount, tx.asset)} ·
                      Remaining:{" "}
                      <span className="font-mono font-semibold text-foreground">
                        {formatCurrencyDisplay(remainingBig.toString(10), tx.asset)}
                      </span>
                    </p>
                  </div>

                  {remainingBig > 0n ? (
                    <IssueRefundDialog
                      originalTransactionId={tx.id}
                      payerName={tx.payer.fullName}
                      pumpLabel={tx.pump?.pumpNumber ?? "Pump"}
                      remainingSmallest={remainingBig.toString(10)}
                      asset={tx.asset}
                      pricePerLitreSmallest={
                        tx.fuelTransaction?.unitPricePerLitre ??
                        tx.pump?.pricePerLitre ??
                        null
                      }
                    />
                  ) : (
                    <span className="rounded-full bg-muted px-2.5 py-1 text-[10px] font-medium text-muted-foreground">
                      Fully Refunded
                    </span>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <section className="space-y-2.5">
        <h2 className="text-sm font-semibold text-foreground">Refund History</h2>
        {stationRefunds.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-xs text-muted-foreground">
              No refunds issued at this station yet.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {stationRefunds.map((refund) => (
              <Card key={refund.id}>
                <CardContent className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-xs font-medium text-foreground">
                      {refund.reason}
                    </p>
                    <p className="text-[11px] capitalize text-muted-foreground">
                      Status: {refund.status}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-foreground">
                    {formatCurrencyDisplay(refund.amount, refund.asset)}
                  </span>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function BusinessRefundsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-44 w-full rounded-xl" />}>
      <BusinessRefundsContent />
    </Suspense>
  );
}
