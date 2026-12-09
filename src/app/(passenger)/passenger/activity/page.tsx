import { Suspense } from "react";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireRoleContext } from "@/features/authentication/session";
import { db, transactions } from "@/lib/db";
import { formatSmallestUnit } from "@/lib/fiber/hex";

async function PassengerActivityContent() {
  const ctx = await requireRoleContext(["passenger"]);

  const items = await db.query.transactions.findMany({
    where: eq(transactions.payerUserId, ctx.user.id),
    orderBy: [desc(transactions.createdAt)],
    limit: 25,
    with: {
      vehicle: true,
      station: true,
    },
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-foreground">
          Payment Activity
        </h1>
        <p className="text-xs text-muted-foreground">
          Tap any trip to open its verified payment receipt.
        </p>
      </div>

      {items.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-xs text-muted-foreground">
            You haven&apos;t made any fare payments yet.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {items.map((tx) => (
            <Link
              key={tx.id}
              href={`/passenger/receipt/${tx.id}`}
              className="block"
            >
              <Card className="transition-colors hover:border-primary/40">
                <CardContent className="flex items-center justify-between py-3">
                  <div className="space-y-0.5">
                    <p className="text-xs font-medium text-foreground">
                      {tx.vehicle
                        ? `${tx.vehicle.displayCode} · ${tx.vehicle.plateNumber}`
                        : tx.station?.name ?? "FareFlow Payment"}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {tx.createdAt.toLocaleDateString()} ·{" "}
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
    </div>
  );
}

export default function PassengerActivityPage() {
  return (
    <Suspense fallback={<Skeleton className="h-48 w-full rounded-xl" />}>
      <PassengerActivityContent />
    </Suspense>
  );
}
