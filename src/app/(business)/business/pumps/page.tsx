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
import { PumpSetupDialog } from "@/features/pumps/components/pump-setup-dialog";
import { db, pumps } from "@/lib/db";
import { DEFAULT_ASSET, formatCurrencyDisplay } from "@/lib/currencies";

async function BusinessPumpsContent() {
  const ctx = await requireRoleContext(["station_cashier", "station_manager"]);
  const stationId = ctx.activeStation?.id;
  const isManager = ctx.activeRole === "station_manager";

  const stationPumps = stationId
    ? await db.query.pumps.findMany({
        where: eq(pumps.stationId, stationId),
      })
    : [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-foreground">
            Pumps &amp; QR Codes
          </h1>
          <p className="text-xs text-muted-foreground">
            Each pump has a unique QR identifier so driver payments reconcile
            automatically.
          </p>
        </div>
        {isManager ? (
          <PumpSetupDialog
            stationName={ctx.activeStation?.name ?? "Station"}
          />
        ) : null}
      </div>

      {stationPumps.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-xs text-muted-foreground">
            No pumps registered yet.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {stationPumps.map((pump) => (
            <Card key={pump.id}>
              <CardHeader className="flex flex-row items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-base">{pump.pumpNumber}</CardTitle>
                  <CardDescription>
                    {pump.fuelType} ·{" "}
                    {pump.pricePerLitre
                      ? `${formatCurrencyDisplay(pump.pricePerLitre, DEFAULT_ASSET)}/L`
                      : "Variable"}
                  </CardDescription>
                </div>
                {isManager ? (
                  <PumpSetupDialog
                    stationName={ctx.activeStation?.name ?? "Station"}
                    existingPump={pump}
                  />
                ) : null}
              </CardHeader>
              <CardContent>
                <div className="rounded-lg border border-dashed bg-muted/40 px-3 py-2 text-center">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Code
                  </p>
                  <p className="font-mono text-sm font-bold text-foreground">
                    {pump.qrCode}
                  </p>
                </div>
              </CardContent>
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
