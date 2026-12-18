import { eq } from "drizzle-orm";
import { verifyPaymentAuthorization } from "@/features/authentication/security";
import { getApiRoleContext } from "@/features/authentication/session";
import {
  createPaymentInvoice,
  executeManagedPayment,
} from "@/features/payments";
import {
  createFuelTransactionSession,
  findPumpByQrCode,
} from "@/features/pumps/service";
import { getUserWalletBalanceSummary } from "@/features/transactions/queries";
import { db, fuelTransactions } from "@/lib/db";
import { DEFAULT_ASSET, formatCurrencyDisplay } from "@/lib/currencies";
import { FiberServiceError } from "@/lib/fiber/errors";
import { formatSmallestUnit } from "@/lib/fiber/hex";

interface DriverFuelPayBody {
  qrCode?: string;
  fuelTransactionId?: string;
  amountDisplay?: string;
  litresDispensed?: string;
  idempotencyKey?: string;
  mode?: "managed" | "invoice";
  pin?: string;
}

export async function GET(request: Request) {
  const auth = await getApiRoleContext(["driver"]);
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const qr = searchParams.get("qr") ?? "";

  try {
    const pump = await findPumpByQrCode(qr);
    return Response.json({
      pump: {
        id: pump.id,
        pumpNumber: pump.pumpNumber,
        qrCode: pump.qrCode,
        fuelType: pump.fuelType,
        pricePerLitre: pump.pricePerLitre,
        priceFormatted: pump.pricePerLitre
          ? formatCurrencyDisplay(pump.pricePerLitre, DEFAULT_ASSET)
          : null,
        station: {
          id: pump.station.id,
          name: pump.station.name,
          address: pump.station.address,
          city: pump.station.city,
        },
      },
    });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error ? error.message : "Pump QR code not found.",
      },
      { status: 404 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await getApiRoleContext(["driver"]);
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  let body: DriverFuelPayBody;
  try {
    body = (await request.json()) as DriverFuelPayBody;
  } catch {
    return Response.json(
      { error: "Invalid fuel payment request body." },
      { status: 400 }
    );
  }

  const idempotencyKey = body.idempotencyKey?.trim();
  const mode = body.mode === "invoice" ? "invoice" : "managed";

  if (!idempotencyKey) {
    return Response.json(
      { error: "Payment reference is required." },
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
    let fuelTxId = body.fuelTransactionId?.trim();
    let stationId: string;
    let pumpId: string;
    let ownerUserId: string;
    let amountSmallest: string;
    let description: string;

    if (fuelTxId) {
      const existingFuelTx = await db.query.fuelTransactions.findFirst({
        where: eq(fuelTransactions.id, fuelTxId),
        with: { station: true, pump: true },
      });

      if (!existingFuelTx) {
        return Response.json(
          { error: "Fuel session not found." },
          { status: 404 }
        );
      }

      stationId = existingFuelTx.stationId;
      pumpId = existingFuelTx.pumpId;
      ownerUserId = existingFuelTx.station.ownerUserId;
      amountSmallest =
        existingFuelTx.dispensedAmount ?? existingFuelTx.expectedAmount;
      description = `FareFlow fuel: ${existingFuelTx.station.name} · ${existingFuelTx.pump.pumpNumber}`;
    } else {
      const qrCode = body.qrCode?.trim() ?? "";
      const amountDisplay = body.amountDisplay?.trim() ?? "";
      const pump = await findPumpByQrCode(qrCode);

      const session = await createFuelTransactionSession({
        pumpId: pump.id,
        driverUserId: auth.ctx.user.id,
        expectedAmountDisplay: amountDisplay,
        litresDispensed: body.litresDispensed,
        initialStatus: "initiated",
      });

      fuelTxId = session.fuelTransaction.id;
      stationId = session.station.id;
      pumpId = session.pump.id;
      ownerUserId = session.station.ownerUserId;
      amountSmallest = session.fuelTransaction.expectedAmount;
      description = `FareFlow fuel: ${session.station.name} · ${session.pump.pumpNumber}`;
    }

    if (mode === "managed") {
      const balance = await getUserWalletBalanceSummary({
        userId: auth.ctx.user.id,
        asset: DEFAULT_ASSET,
      });
      if (BigInt(amountSmallest) > BigInt(balance.availableShannons)) {
        return Response.json(
          {
            error: `Insufficient driver wallet balance (${balance.availableFormatted} ${DEFAULT_ASSET} available, ${formatCurrencyDisplay(amountSmallest, DEFAULT_ASSET)} requested).`,
          },
          { status: 400 }
        );
      }
    }

    if (mode === "invoice") {
      const { transaction, created } = await createPaymentInvoice({
        idempotencyKey,
        payerUserId: auth.ctx.user.id,
        recipientUserId: ownerUserId,
        purpose: "fuel_payment",
        destinationType: "station_pump",
        stationId,
        pumpId,
        amount: amountSmallest,
        asset: DEFAULT_ASSET,
        description,
      });

      await db
        .update(fuelTransactions)
        .set({ transactionId: transaction.id, updatedAt: new Date() })
        .where(eq(fuelTransactions.id, fuelTxId));

      return Response.json({
        fuelTransactionId: fuelTxId,
        transaction: {
          id: transaction.id,
          status: transaction.status,
          amountFormatted: formatSmallestUnit(transaction.amount, 8),
          asset: transaction.asset,
          fiberInvoice: transaction.fiberInvoice,
          failureReason: transaction.failureReason,
          verifiedAt: transaction.verifiedAt,
        },
        created,
        receiptUrl: `/driver/receipt/${transaction.id}`,
      });
    }

    const { transaction, wasDuplicate, error } = await executeManagedPayment({
      idempotencyKey,
      payerUserId: auth.ctx.user.id,
      recipientUserId: ownerUserId,
      purpose: "fuel_payment",
      destinationType: "station_pump",
      stationId,
      pumpId,
      amount: amountSmallest,
      asset: DEFAULT_ASSET,
      description,
    });

    await db
      .update(fuelTransactions)
      .set({
        transactionId: transaction.id,
        lifecycleStatus:
          transaction.status === "succeeded" ? "paid" : undefined,
        updatedAt: new Date(),
      })
      .where(eq(fuelTransactions.id, fuelTxId));

    return Response.json({
      fuelTransactionId: fuelTxId,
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
      receiptUrl: `/driver/receipt/${transaction.id}`,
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
            : "Unable to process fuel payment.",
      },
      { status: 400 }
    );
  }
}
