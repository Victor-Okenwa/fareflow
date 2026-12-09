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
import { db, transactions } from "@/lib/db";
import { formatSmallestUnit } from "@/lib/fiber/hex";

async function PassengerHomeContent() {
  const ctx = await requireRoleContext(["passenger"]);
  const firstName = ctx.user.fullName.split(" ")[0] || "Traveler";

  const recentTxs = await db.query.transactions.findMany({
    where: eq(transactions.payerUserId, ctx.user.id),
    orderBy: [desc(transactions.createdAt)],
    limit: 5,
    with: {
      vehicle: true,
      station: true,
    },
  });

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <p className="text-xs font-medium text-muted-foreground">
          Passenger Wallet
        </p>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Where to today, {firstName}?
        </h1>
      </div>

      <Card className="border-primary/20 bg-primary text-primary-foreground shadow-sm">
        <CardHeader>
          <CardTitle className="text-base text-white">
            Pay a Driver Fast
          </CardTitle>
          <CardDescription className="text-blue-100">
            Nearby vehicle discovery and verified instant fare payments are
            coming next in Category 4 (M4.1).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-xl bg-white/15 px-3.5 py-2.5 text-xs text-white">
            Match your driver&apos;s vehicle code (e.g.{" "}
            <span className="font-semibold">KK-42</span>) and pay with zero
            transfer delays or screenshot confusion.
          </div>
        </CardContent>
      </Card>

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
              No trips paid yet. Your verified fare receipts will appear here
              once you complete a ride.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {recentTxs.map((tx) => (
              <Card key={tx.id}>
                <CardContent className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-xs font-medium text-foreground">
                      {tx.vehicle
                        ? `${tx.vehicle.displayCode} · ${tx.vehicle.plateNumber}`
                        : tx.station?.name ?? "FareFlow Payment"}
                    </p>
                    <p className="text-[11px] capitalize text-muted-foreground">
                      {tx.status}
                    </p>
                  </div>
                  <p className="text-xs font-semibold text-foreground">
                    {formatSmallestUnit(tx.amount, 8)} {tx.asset}
                  </p>
                </CardContent>
              </Card>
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
