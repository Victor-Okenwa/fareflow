import { and, eq } from "drizzle-orm";
import { connection } from "next/server";
import { getApiRoleContext } from "@/features/authentication/session";
import { buildWokwiSerialCommand } from "@/features/devices/beacon-payload";
import { db, transactions } from "@/lib/db";

export async function GET(request: Request) {
  await connection();

  const auth = await getApiRoleContext(["driver"]);
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const txId = searchParams.get("txId")?.trim();
  if (!txId) {
    return Response.json(
      { error: "Transaction ID (txId) is required." },
      { status: 400 }
    );
  }

  const tx = await db.query.transactions.findFirst({
    where: and(
      eq(transactions.id, txId),
      eq(transactions.recipientUserId, auth.ctx.user.id)
    ),
    with: {
      vehicle: {
        columns: { displayCode: true },
      },
    },
  });

  if (!tx) {
    return Response.json(
      { error: "Transaction not found on your driver account." },
      { status: 404 }
    );
  }

  const serialCommand = buildWokwiSerialCommand({
    id: tx.id,
    status: tx.status,
    verifiedAt: tx.verifiedAt,
    amount: tx.amount,
    asset: tx.asset,
    vehicleDisplayCode: tx.vehicle?.displayCode ?? null,
  });

  if (!serialCommand) {
    return Response.json(
      {
        verified: false,
        serialCommand: null,
        error: "Transaction is not backend-verified yet.",
      },
      { status: 409 }
    );
  }

  return Response.json({
    verified: true,
    serialCommand,
  });
}
