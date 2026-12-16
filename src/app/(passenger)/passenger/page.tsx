import { Suspense } from "react";
import Link from "next/link";
import { desc, eq, or } from "drizzle-orm";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireRoleContext } from "@/features/authentication/session";
import { PassengerFareDiscovery } from "@/features/payments/components/passenger-fare-discovery";
import { PassengerWalletCard } from "@/features/payments/components/passenger-wallet-card";
import {
  describeUserTransaction,
  getUserWalletBalanceSummary,
} from "@/features/transactions/queries";
import { scanSimulatedNearbyVehicles } from "@/features/discovery/service";
import { getActiveStationsWithPumps } from "@/features/stations/service";
import { db, transactions } from "@/lib/db";
import { formatCurrencyDisplay } from "@/lib/currencies";
import { cn } from "@/lib/utils";

async function PassengerHomeContent() {
  const ctx = await requireRoleContext(["passenger"]);
  const firstName = ctx.user.fullName.split(" ")[0] || "Traveler";

  const [walletBalance, nearbyVehicles, stations, recentTxs] = await Promise.all([
    getUserWalletBalanceSummary({ userId: ctx.user.id }),
    scanSimulatedNearbyVehicles(),
    getActiveStationsWithPumps(),
    db.query.transactions.findMany({
      where: or(
        eq(transactions.payerUserId, ctx.user.id),
        eq(transactions.recipientUserId, ctx.user.id)
      ),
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

      <PassengerWalletCard balance={walletBalance} />

      <PassengerFareDiscovery
        vehicles={nearbyVehicles}
        stations={stations}
        currentUserId={ctx.user.id}
      />

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">
            Recent Trips &amp; Wallet Activity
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
              No activity yet. Top up your wallet or select a nearby Keke, bus,
              taxi, or Okada above to pay a fare.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {recentTxs.map((tx) => {
              const { title, isCredit } = describeUserTransaction(
                tx,
                ctx.user.id
              );

              return (
                <Link
                  key={tx.id}
                  href={`/passenger/receipt/${tx.id}`}
                  className="block"
                >
                  <Card className="transition-colors hover:border-primary/40">
                    <CardContent className="flex items-center justify-between py-3">
                      <div>
                        <p className="text-xs font-medium text-foreground">
                          {title}
                        </p>
                        <p className="text-[11px] capitalize text-muted-foreground">
                          {tx.status === "succeeded"
                            ? "Verified"
                            : tx.status}
                        </p>
                      </div>
                      <p
                        className={cn(
                          "font-mono text-xs font-semibold",
                          isCredit && tx.status === "succeeded"
                            ? "text-teal-600"
                            : "text-foreground"
                        )}
                      >
                        {isCredit ? "+" : "-"}
                        {formatCurrencyDisplay(tx.amount, tx.asset)}
                      </p>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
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
          <Skeleton className="h-40 w-full rounded-2xl" />
          <Skeleton className="h-36 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
        </div>
      }
    >
      <PassengerHomeContent />
    </Suspense>
  );
}
