import { and, eq, ne } from "drizzle-orm";
import {
  executeManagedPayment,
  type PaymentOrchestratorDeps,
} from "@/features/payments";
import { db as defaultDb, type Database } from "@/lib/db";
import { refunds, transactions, userRoles } from "@/lib/db/schema";
import {
  formatCurrencyDisplay,
  parseCurrencyInputToSmallest,
} from "@/lib/currencies";
import { FiberServiceError } from "@/lib/fiber/errors";

export interface IssueStationRefundInput {
  originalTransactionId: string;
  stationId: string;
  initiatedByUserId: string;
  amountDisplay: string;
  reason: string;
  idempotencyKey: string;
}

export async function getRemainingRefundableSmallest(
  originalTransactionId: string,
  db: Database = defaultDb
): Promise<{
  originalAmount: bigint;
  refundedNonFailed: bigint;
  remaining: bigint;
}> {
  const originalTx = await db.query.transactions.findFirst({
    where: eq(transactions.id, originalTransactionId),
  });

  if (!originalTx) {
    throw new Error("Original payment transaction not found.");
  }

  const existingRefunds = await db.query.refunds.findMany({
    where: and(
      eq(refunds.originalTransactionId, originalTransactionId),
      ne(refunds.status, "failed")
    ),
  });

  const originalAmount = BigInt(originalTx.amount);
  const refundedNonFailed = existingRefunds.reduce(
    (sum, item) => sum + BigInt(item.amount),
    0n
  );
  const remaining =
    originalAmount > refundedNonFailed ? originalAmount - refundedNonFailed : 0n;

  return { originalAmount, refundedNonFailed, remaining };
}

export async function issueStationPartialRefund(
  input: IssueStationRefundInput,
  deps?: PaymentOrchestratorDeps
) {
  const db = deps?.db ?? defaultDb;
  const reason = input.reason.trim();
  const idempotencyKey = input.idempotencyKey.trim();

  if (!reason) {
    throw new FiberServiceError(
      "INVALID_AMOUNT",
      "Refund reason is required",
      "Please enter a reason for this refund."
    );
  }

  if (!idempotencyKey) {
    throw new FiberServiceError(
      "INVALID_AMOUNT",
      "Refund idempotencyKey is required",
      "Invalid refund request reference."
    );
  }

  // 1. Enforce station_cashier / station_manager permission scoped to stationId
  const staffRole = await db.query.userRoles.findFirst({
    where: and(
      eq(userRoles.userId, input.initiatedByUserId),
      eq(userRoles.stationId, input.stationId)
    ),
  });

  if (
    !staffRole ||
    (staffRole.role !== "station_cashier" &&
      staffRole.role !== "station_manager")
  ) {
    throw new FiberServiceError(
      "UNAUTHORIZED",
      `User ${input.initiatedByUserId} lacks station role on ${input.stationId}`,
      "Only authorized station cashiers or managers can issue refunds."
    );
  }

  // 2. Validate original payment belongs to this station and is verified succeeded
  const originalTx = await db.query.transactions.findFirst({
    where: and(
      eq(transactions.id, input.originalTransactionId),
      eq(transactions.stationId, input.stationId)
    ),
    with: { station: true },
  });

  if (!originalTx || !originalTx.station) {
    throw new FiberServiceError(
      "PAYMENT_NOT_FOUND",
      `Original transaction ${input.originalTransactionId} not found for station ${input.stationId}`,
      "Original payment was not found on this station."
    );
  }

  if (
    originalTx.purpose !== "fuel_payment" ||
    originalTx.status !== "succeeded" ||
    originalTx.verifiedAt === null
  ) {
    throw new FiberServiceError(
      "INVALID_AMOUNT",
      `Original transaction ${originalTx.id} is not a verified fuel payment`,
      "Only verified fuel payments can be refunded."
    );
  }

  // 3. Enforce exact BigInt remaining refundable cap
  const requestedSmallest = parseCurrencyInputToSmallest(
    input.amountDisplay,
    originalTx.asset
  );
  const requestedBig = BigInt(requestedSmallest);

  const { remaining } = await getRemainingRefundableSmallest(originalTx.id, db);
  if (requestedBig > remaining) {
    const remainingFormatted = formatCurrencyDisplay(
      remaining.toString(10),
      originalTx.asset
    );
    throw new FiberServiceError(
      "INVALID_AMOUNT",
      `Refund ${requestedSmallest} exceeds remaining refundable ${remaining.toString(10)}`,
      `Refund amount exceeds remaining refundable balance (${remainingFormatted}).`
    );
  }

  // 4. Execute separate Fiber return payment to original payer
  const { transaction: refundTx, error: paymentError } =
    await executeManagedPayment(
      {
        idempotencyKey,
        payerUserId: originalTx.station.ownerUserId,
        recipientUserId: originalTx.payerUserId,
        purpose: "refund",
        destinationType: "user_refund",
        stationId: originalTx.stationId ?? undefined,
        pumpId: originalTx.pumpId ?? undefined,
        amount: requestedSmallest,
        asset: originalTx.asset,
        description: `FareFlow refund (${originalTx.station.name}): ${reason}`,
      },
      deps
    );

  const refundStatus =
    refundTx.status === "succeeded"
      ? "succeeded"
      : refundTx.status === "failed" || refundTx.status === "expired"
        ? "failed"
        : "processing";

  const now = new Date();
  const [refundRecord] = await db
    .insert(refunds)
    .values({
      originalTransactionId: originalTx.id,
      refundTransactionId: refundTx.id,
      stationId: input.stationId,
      initiatedByUserId: input.initiatedByUserId,
      approvedByUserId:
        refundStatus === "succeeded" ? input.initiatedByUserId : null,
      amount: requestedSmallest,
      asset: originalTx.asset,
      reason,
      status: refundStatus,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  return {
    refund: refundRecord,
    refundTransaction: refundTx,
    error: paymentError,
  };
}
