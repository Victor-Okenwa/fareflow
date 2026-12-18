import { verifyPaymentAuthorization } from "@/features/authentication/security";
import { getApiRoleContext } from "@/features/authentication/session";
import {
  createPaymentInvoice,
  executeManagedPayment,
} from "@/features/payments";
import { validateVehicleForFarePayment } from "@/features/transactions/queries";
import { getUserWalletBalanceSummary } from "@/features/transactions/queries";
import {
  DEFAULT_ASSET,
  formatCurrencyDisplay,
  parseCurrencyInputToSmallest,
} from "@/lib/currencies";
import { FiberServiceError } from "@/lib/fiber/errors";

interface FarePaymentBody {
  vehicleId?: string;
  amountDisplay?: string;
  idempotencyKey?: string;
  mode?: "managed" | "invoice";
  pin?: string;
}

export async function POST(request: Request) {
  const auth = await getApiRoleContext(["passenger"]);
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  let body: FarePaymentBody;
  try {
    body = (await request.json()) as FarePaymentBody;
  } catch {
    return Response.json(
      { error: "Invalid payment request body." },
      { status: 400 }
    );
  }

  const vehicleId = body.vehicleId?.trim();
  const idempotencyKey = body.idempotencyKey?.trim();
  const amountDisplay = body.amountDisplay?.trim() ?? "";
  const mode = body.mode === "invoice" ? "invoice" : "managed";

  if (!vehicleId || !idempotencyKey) {
    return Response.json(
      { error: "Vehicle selection and payment reference are required." },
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

  try {
    const vehicle = await validateVehicleForFarePayment({
      vehicleId,
      payerUserId: auth.ctx.user.id,
    });

    const amountSmallest = parseCurrencyInputToSmallest(
      amountDisplay,
      vehicle.asset
    );
    const description = `FareFlow fare: ${vehicle.displayCode} (${vehicle.plateNumber})`;

    if (mode === "managed") {
      const balance = await getUserWalletBalanceSummary({
        userId: auth.ctx.user.id,
        asset: DEFAULT_ASSET,
      });
      if (BigInt(amountSmallest) > BigInt(balance.availableShannons)) {
        return Response.json(
          {
            error: `Insufficient wallet balance (${balance.availableFormatted} ${DEFAULT_ASSET} available, ${formatCurrencyDisplay(amountSmallest, DEFAULT_ASSET)} requested).`,
          },
          { status: 400 }
        );
      }
    }

    if (mode === "invoice") {
      const { transaction, created } = await createPaymentInvoice({
        idempotencyKey,
        payerUserId: auth.ctx.user.id,
        recipientUserId: vehicle.driverUserId,
        purpose: "transport_fare",
        destinationType: "vehicle",
        vehicleId: vehicle.id,
        amount: amountSmallest,
        asset: DEFAULT_ASSET,
        description,
      });

      return Response.json({
        transaction: {
          id: transaction.id,
          status: transaction.status,
          amountFormatted: formatCurrencyDisplay(transaction.amount, transaction.asset),
          asset: transaction.asset,
          fiberInvoice: transaction.fiberInvoice,
          failureReason: transaction.failureReason,
          verifiedAt: transaction.verifiedAt,
        },
        created,
        wasDuplicate: !created,
        errorMessage: null,
        receiptUrl: `/passenger/receipt/${transaction.id}`,
      });
    }

    const { transaction, wasDuplicate, error } = await executeManagedPayment({
      idempotencyKey,
      payerUserId: auth.ctx.user.id,
      recipientUserId: vehicle.driverUserId,
      purpose: "transport_fare",
      destinationType: "vehicle",
      vehicleId: vehicle.id,
      amount: amountSmallest,
      asset: vehicle.asset,
      description,
    });

    return Response.json({
      transaction: {
        id: transaction.id,
        status: transaction.status,
        amountFormatted: formatCurrencyDisplay(transaction.amount, transaction.asset),
        asset: transaction.asset,
        fiberInvoice: transaction.fiberInvoice,
        failureReason: transaction.failureReason,
        verifiedAt: transaction.verifiedAt,
      },
      wasDuplicate,
      errorMessage: error?.userMessage ?? transaction.failureReason ?? null,
      errorCode: error?.code ?? null,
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
            : "Unable to initiate fare payment.",
      },
      { status: 400 }
    );
  }
}
