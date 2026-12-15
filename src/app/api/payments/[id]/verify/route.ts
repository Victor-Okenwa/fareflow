import { getApiRoleContext } from "@/features/authentication/session";
import { verifyTransactionWithFiber } from "@/features/payments";
import { getTransactionReceiptForUser } from "@/features/transactions/queries";
import { USER_ROLES } from "@/lib/db/schema/users";
import { FiberServiceError } from "@/lib/fiber/errors";
import { formatCurrencyDisplay } from "@/lib/currencies";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const auth = await getApiRoleContext(USER_ROLES);

  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  const existing = await getTransactionReceiptForUser({
    transactionId: id,
    userId: auth.ctx.user.id,
  });

  if (!existing) {
    return Response.json(
      { error: "Payment record not found." },
      { status: 404 }
    );
  }

  try {
    const updated = await verifyTransactionWithFiber(existing.id);

    return Response.json({
      transaction: {
        id: updated.id,
        status: updated.status,
        amountFormatted: formatCurrencyDisplay(updated.amount, updated.asset),
        asset: updated.asset,
        fiberInvoice: updated.fiberInvoice,
        failureReason: updated.failureReason,
        verifiedAt: updated.verifiedAt,
      },
      receiptUrl: `/passenger/receipt/${updated.id}`,
    });
  } catch (error) {
    if (error instanceof FiberServiceError) {
      return Response.json(
        { error: error.userMessage, errorCode: error.code },
        { status: 502 }
      );
    }

    return Response.json(
      { error: "Unable to verify payment status right now." },
      { status: 500 }
    );
  }
}
