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
import { db, refunds } from "@/lib/db";
import { formatCurrencyDisplay } from "@/lib/currencies";

async function BusinessRefundsContent() {
  const ctx = await requireRoleContext(["station_cashier", "station_manager"]);
  const stationId = ctx.activeStation?.id;

  const items = stationId
    ? await db.query.refunds.findMany({
        where: eq(refunds.stationId, stationId),
        orderBy: [desc(refunds.createdAt)],
        limit: 25,
      })
    : [];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Station Refunds</CardTitle>
          <CardDescription>
            Partial and full return-payment refunds (with server-enforced
            remaining balance caps) arrive in Category 4 (M4.4).
          </CardDescription>
        </CardHeader>
      </Card>

      {items.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-xs text-muted-foreground">
            No refunds issued at this station yet.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {items.map((refund) => (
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
                <span className="text-xs font-semibold text-foreground">
                  {formatCurrencyDisplay(refund.amount, refund.asset)}
                </span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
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
