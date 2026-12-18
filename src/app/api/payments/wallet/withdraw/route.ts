import { verifyPaymentAuthorization } from "@/features/authentication/security";
import { getApiRoleContext } from "@/features/authentication/session";
import {
  executeWalletWithdrawal,
  parseExternalWithdrawalInvoice,
} from "@/features/payments";
import { getUserWalletBalanceSummary } from "@/features/transactions/queries";
import { DEFAULT_ASSET, formatCurrencyDisplay } from "@/lib/currencies";
import { USER_ROLES } from "@/lib/db/schema/users";
import { FiberServiceError } from "@/lib/fiber/errors";

interface WalletWithdrawBody {
  invoice?: string;
  idempotencyKey?: string;
  previewOnly?: boolean;
  pin?: string;
}

export async function POST(request: Request) {
  const auth = await getApiRoleContext(USER_ROLES);
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  let body: WalletWithdrawBody;
  try {
    body = (await request.json()) as WalletWithdrawBody;
  } catch {
    return Response.json(
      { error: "Invalid withdrawal request body." },
      { status: 400 }
    );
  }

  const invoice = body.invoice?.trim() ?? "";
  if (!invoice) {
    return Response.json(
      { error: "Please paste a payment request code from your external wallet." },
      { status: 400 }
    );
  }

  try {
    if (body.previewOnly) {
      const [parsed, balance] = await Promise.all([
        parseExternalWithdrawalInvoice(invoice, undefined, DEFAULT_ASSET),
        getUserWalletBalanceSummary({
          userId: auth.ctx.user.id,
          asset: DEFAULT_ASSET,
        }),
      ]);

      const sufficientBalance =
        BigInt(parsed.amountShannons) <= BigInt(balance.availableShannons);

      return Response.json({
        preview: {
          amountFormatted: formatCurrencyDisplay(
            parsed.amountShannons,
            parsed.asset
          ),
          asset: parsed.asset,
          availableFormatted: formatCurrencyDisplay(
            balance.availableShannons,
            balance.asset
          ),
          sufficientBalance,
        },
      });
    }

    const idempotencyKey = body.idempotencyKey?.trim() ?? "";
    if (!idempotencyKey) {
      return Response.json(
        { error: "Withdrawal request reference is required." },
        { status: 400 }
      );
    }

    const authz = await verifyPaymentAuthorization({
      userId: auth.ctx.user.id,
      pin: body.pin,
    });
    if (!authz.ok) {
      return Response.json({ error: authz.error }, { status: authz.status });
    }

    const { transaction, wasDuplicate, error } = await executeWalletWithdrawal({
      idempotencyKey,
      userId: auth.ctx.user.id,
      invoice,
      asset: DEFAULT_ASSET,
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
      wasDuplicate,
      errorMessage: error?.userMessage ?? transaction.failureReason ?? null,
      receiptUrl: `/passenger/receipt/${transaction.id}`,
    });
  } catch (error) {
    if (error instanceof FiberServiceError) {
      const isClientError =
        error.code === "INVALID_AMOUNT" ||
        error.code === "INVALID_INVOICE" ||
        error.code === "INSUFFICIENT_LIQUIDITY";

      return Response.json(
        { error: error.userMessage, errorCode: error.code },
        { status: isClientError ? 400 : 502 }
      );
    }

    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to process wallet withdrawal.",
      },
      { status: 400 }
    );
  }
}
