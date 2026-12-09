import { connection } from "next/server";
import { getApiRoleContext } from "@/features/authentication/session";
import { getDriverVerifiedConfirmations } from "@/features/transactions/queries";

export async function GET(request: Request) {
  await connection();
  const auth = await getApiRoleContext(["driver"]);
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  const url = new URL(request.url);
  const sinceRaw = Number(url.searchParams.get("since") ?? "0");
  const sinceMs = Number.isFinite(sinceRaw) && sinceRaw > 0 ? sinceRaw : 0;

  const result = await getDriverVerifiedConfirmations({
    driverUserId: auth.ctx.user.id,
    sinceMs,
  });

  return Response.json({
    todayFormatted: result.todayFormatted,
    totalFormatted: result.totalFormatted,
    totalTripsCount: result.totalTripsCount,
    verifiedFares: result.verifiedFares,
    newConfirmations: result.newConfirmations,
    serverTimeMs: Date.now(),
  });
}
