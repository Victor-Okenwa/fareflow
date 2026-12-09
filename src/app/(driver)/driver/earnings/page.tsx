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
import { db, transactions } from "@/lib/db";
import { formatSmallestUnit } from "@/lib/fiber/hex";

async function DriverEarningsContent() {
  const ctx = await requireRoleContext(["driver"]);

  const items = await db.query.transactions.findMany({
    where: eq(transactions.recipientUserId, ctx.user.id),
    orderBy: [desc(transactions.createdAt)],
    limit: 25,
    with: {
      payer: true,
    },
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Driver Vehicles &amp; Ledger</CardTitle>
          <CardDescription>
            {ctx.vehicles.length > 0
              ? `Registered vehicles: ${ctx.vehicles.map((v) => `${v.displayCode} (${v.plateNumber})`).join(", ")}`
              : "Vehicle registration will be available in Category 4 (M4.2)."}
          </CardDescription>
        </CardHeader>
      </Card>

      {items.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-xs text-muted-foreground">
            Your incoming fare history is empty.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {items.map((tx) => (
            <Card key={tx.id}>
              <CardContent className="flex items-center justify-between py-3">
                <div>
                  <p className="text-xs font-medium text-foreground">
                    From {tx.payer.fullName}
                  </p>
                  <p className="text-[11px] capitalize text-muted-foreground">
                    Status: {tx.status}
                  </p>
                </div>
                <span className="text-xs font-semibold text-foreground">
                  {formatSmallestUnit(tx.amount, 8)} {tx.asset}
                </span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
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
