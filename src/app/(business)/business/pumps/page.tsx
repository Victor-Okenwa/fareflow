import { Suspense } from "react";
import { eq } from "drizzle-orm";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireRoleContext } from "@/features/authentication/session";
import { db, pumps } from "@/lib/db";

async function BusinessPumpsContent() {
  const ctx = await requireRoleContext(["station_cashier", "station_manager"]);
  const stationId = ctx.activeStation?.id;

  const stationPumps = stationId
    ? await db.query.pumps.findMany({
        where: eq(pumps.stationId, stationId),
      })
    : [];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-foreground">
          Pumps &amp; QR Codes
        </h1>
        <p className="text-xs text-muted-foreground">
          Each pump has a unique QR identifier so driver payments reconcile
          automatically.
        </p>
      </div>

      {stationPumps.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-xs text-muted-foreground">
            No pumps registered yet. Pump creation &amp; QR generation will be
            enabled in Category 4 (M4.3).
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {stationPumps.map((pump) => (
            <Card key={pump.id}>
              <CardHeader>
                <CardTitle>{pump.pumpNumber}</CardTitle>
                <CardDescription>
                  Fuel: {pump.fuelType} · QR:{" "}
                  <span className="font-mono font-medium text-foreground">
                    {pump.qrCode}
                  </span>
                </CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default function BusinessPumpsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-44 w-full rounded-xl" />}>
      <BusinessPumpsContent />
    </Suspense>
  );
}
