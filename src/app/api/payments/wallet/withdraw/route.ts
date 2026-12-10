import { getApiRoleContext } from "@/features/authentication/session";
import {
  executeWalletWithdrawal,
  parseExternalWithdrawalInvoice,
} from "@/features/payments";
import { getUserWalletBalanceSummary } from "@/features/transactions/queries";
import { USER_ROLES } from "@/lib/db/schema/users";
import { FiberServiceError } from "@/lib/fiber/errors";
import { formatSmallestUnit } from "@/lib/fiber/hex";

interface WalletWithdrawBody {
  invoice?: string;
  idempotencyKey?: string;
  previewOnly?: boolean;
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
        parseExternalWithdrawalInvoice(invoice, undefined, "CKB"),
        getUserWalletBalanceSummary({
          userId: auth.ctx.user.id,
          asset: "CKB",
        }),
      ]);

      const sufficientBalance =
        BigInt(parsed.amountShannons) <= BigInt(balance.availableShannons);

      return Response.json({
        preview: {
          amountFormatted: parsed.amountFormatted,
          asset: parsed.asset,
          availableFormatted: balance.availableFormatted,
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

    const { transaction, wasDuplicate, error } = await executeWalletWithdrawal({
      idempotencyKey,
      userId: auth.ctx.user.id,
      invoice,
      asset: "CKB",
    });

    return Response.json({
      transaction: {
        id: transaction.id,
        status: transaction.status,
        amountFormatted: formatSmallestUnit(transaction.amount, 8),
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
