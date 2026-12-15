import { connection } from "next/server";
import { getApiRoleContext } from "@/features/authentication/session";
import { getStationOperationsSnapshot } from "@/features/stations/service";

export async function GET() {
  await connection();

  const auth = await getApiRoleContext(["station_cashier", "station_manager"]);
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  if (!auth.ctx.activeStation) {
    return Response.json(
      { error: "No station assigned to your account." },
      { status: 404 }
    );
  }

  const snapshot = await getStationOperationsSnapshot(
    auth.ctx.activeStation.id
  );

  return Response.json({
    stationId: auth.ctx.activeStation.id,
    verifiedSalesFormatted: snapshot.verifiedSalesFormatted,
    verifiedRefundedFormatted: snapshot.verifiedRefundedFormatted,
    netSalesFormatted: snapshot.netSalesFormatted,
    latestPayments: snapshot.fuelPayments.slice(0, 15).map((tx) => ({
      id: tx.id,
      amount: tx.amount,
      asset: tx.asset,
      status: tx.status,
      payerName: tx.payer.fullName,
      pumpNumber: tx.pump?.pumpNumber ?? "Pump",
      verifiedAtMs: tx.verifiedAt ? tx.verifiedAt.getTime() : null,
    })),
    serverTimeMs: Date.now(),
  });
}
