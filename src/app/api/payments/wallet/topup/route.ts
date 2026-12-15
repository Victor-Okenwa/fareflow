import { getApiRoleContext } from "@/features/authentication/session";
import { createPaymentInvoice } from "@/features/payments";
import { DEFAULT_ASSET, formatCurrencyDisplay, parseCurrencyInputToSmallest } from "@/lib/currencies";
import { USER_ROLES } from "@/lib/db/schema/users";
import { FiberServiceError } from "@/lib/fiber/errors";

interface WalletTopUpBody {
  amountDisplay?: string;
  idempotencyKey?: string;
}

export async function POST(request: Request) {
  const auth = await getApiRoleContext(USER_ROLES);
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  let body: WalletTopUpBody;
  try {
    body = (await request.json()) as WalletTopUpBody;
  } catch {
    return Response.json(
      { error: "Invalid top-up request body." },
      { status: 400 }
    );
  }

  const amountDisplay = body.amountDisplay?.trim() ?? "";
  const idempotencyKey = body.idempotencyKey?.trim() ?? "";

  if (!idempotencyKey) {
    return Response.json(
      { error: "Top-up request reference is required." },
      { status: 400 }
    );
  }

  try {
    const amountSmallest = parseCurrencyInputToSmallest(
      amountDisplay,
      DEFAULT_ASSET
    );

    const { transaction, created } = await createPaymentInvoice({
      idempotencyKey,
      payerUserId: auth.ctx.user.id,
      recipientUserId: auth.ctx.user.id,
      purpose: "wallet_topup",
      destinationType: "user_wallet",
      amount: amountSmallest,
      asset: DEFAULT_ASSET,
      description: `FareFlow wallet top-up (${auth.ctx.user.fullName})`,
    });

    return Response.json({
      transaction: {
        id: transaction.id,
        status: transaction.status,
        amountFormatted: formatCurrencyDisplay(
          transaction.amount,
          transaction.asset
        ),
        asset: transaction.asset,
        fiberInvoice: transaction.fiberInvoice,
        failureReason: transaction.failureReason,
        verifiedAt: transaction.verifiedAt,
      },
      created,
      receiptUrl: `/passenger/receipt/${transaction.id}`,
    });
  } catch (error) {
    if (error instanceof FiberServiceError) {
      return Response.json(
        { error: error.userMessage, errorCode: error.code },
        { status: error.code === "INVALID_AMOUNT" ? 400 : 502 }
      );
    }

    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to create wallet top-up request.",
      },
      { status: 400 }
    );
  }
}
