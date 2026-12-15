import { getApiRoleContext } from "@/features/authentication/session";
import { issueStationPartialRefund } from "@/features/refunds/service";
import { FiberServiceError } from "@/lib/fiber/errors";
import { formatSmallestUnit } from "@/lib/fiber/hex";

interface RefundRequestBody {
  originalTransactionId?: string;
  amountDisplay?: string;
  reason?: string;
  idempotencyKey?: string;
}

export async function POST(request: Request) {
  const auth = await getApiRoleContext(["station_cashier", "station_manager"]);
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  if (!auth.ctx.activeStation) {
    return Response.json(
      { error: "No active station assigned to your account." },
      { status: 404 }
    );
  }

  let body: RefundRequestBody;
  try {
    body = (await request.json()) as RefundRequestBody;
  } catch {
    return Response.json(
      { error: "Invalid refund request body." },
      { status: 400 }
    );
  }

  if (!body.originalTransactionId || !body.amountDisplay || !body.reason) {
    return Response.json(
      { error: "Original payment, amount, and reason are required." },
      { status: 400 }
    );
  }

  try {
    const { refund, refundTransaction, error } =
      await issueStationPartialRefund({
        originalTransactionId: body.originalTransactionId,
        stationId: auth.ctx.activeStation.id,
        initiatedByUserId: auth.ctx.user.id,
        amountDisplay: body.amountDisplay,
        reason: body.reason,
        idempotencyKey: body.idempotencyKey?.trim() || crypto.randomUUID(),
      });

    return Response.json({
      refund: {
        id: refund.id,
        status: refund.status,
        amountFormatted: formatSmallestUnit(refund.amount, 8),
        asset: refund.asset,
        reason: refund.reason,
      },
      refundTransaction: {
        id: refundTransaction.id,
        status: refundTransaction.status,
      },
      errorMessage: error?.userMessage ?? refundTransaction.failureReason ?? null,
    });
  } catch (error) {
    if (error instanceof FiberServiceError) {
      const status =
        error.code === "INVALID_AMOUNT" || error.code === "PAYMENT_NOT_FOUND"
          ? 422
          : error.code === "UNAUTHORIZED"
            ? 403
            : 502;
      return Response.json(
        { error: error.userMessage, errorCode: error.code },
        { status }
      );
    }

    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to process refund.",
      },
      { status: 400 }
    );
  }
}
