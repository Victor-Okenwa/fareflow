import { and, desc, eq, isNotNull, or } from "drizzle-orm";
import { db as defaultDb, type Database } from "@/lib/db";
import {
  transactions,
  vehicles,
  type TransactionPurpose,
} from "@/lib/db/schema";
import { formatSmallestUnit } from "@/lib/fiber/hex";
import { DEFAULT_ASSET, formatCurrencyDisplay } from "@/lib/currencies";

export interface UserWalletBalanceSummary {
  asset: string;
  availableShannons: string;
  availableFormatted: string;
  totalCreditsShannons: string;
  totalCreditsFormatted: string;
  totalDebitsShannons: string;
  totalDebitsFormatted: string;
  pendingTopUpCount: number;
}

export function describeUserTransaction(
  tx: {
    purpose: TransactionPurpose;
    payerUserId: string;
    recipientUserId: string | null;
    vehicle?: { displayCode: string; plateNumber: string } | null;
    station?: { name: string } | null;
  },
  userId: string
): { title: string; isCredit: boolean } {
  if (tx.purpose === "wallet_topup") {
    return { title: "Wallet Top-Up", isCredit: true };
  }
  if (tx.purpose === "wallet_withdrawal") {
    return { title: "Wallet Withdrawal", isCredit: false };
  }
  if (tx.purpose === "refund") {
    return {
      title: tx.station?.name ? `Refund · ${tx.station.name}` : "Payment Refund",
      isCredit: tx.recipientUserId === userId,
    };
  }

  const isCredit =
    tx.recipientUserId === userId && tx.payerUserId !== userId;
  const title = tx.vehicle
    ? `${tx.vehicle.displayCode} · ${tx.vehicle.plateNumber}`
    : tx.station?.name ?? "FareFlow Payment";

  return { title, isCredit };
}

export async function getUserWalletBalanceSummary(
  input: { userId: string; asset?: string },
  db: Database = defaultDb
): Promise<UserWalletBalanceSummary> {
  const asset = (input.asset ?? DEFAULT_ASSET).trim().toUpperCase();

  const rows = await db.query.transactions.findMany({
    where: and(
      eq(transactions.asset, asset),
      or(
        eq(transactions.payerUserId, input.userId),
        eq(transactions.recipientUserId, input.userId)
      )
    ),
    columns: {
      payerUserId: true,
      recipientUserId: true,
      purpose: true,
      amount: true,
      status: true,
      verifiedAt: true,
    },
  });

  let credits = 0n;
  let debits = 0n;
  let pendingTopUpCount = 0;

  for (const row of rows) {
    const amountBig = BigInt(row.amount);
    const isVerified = row.status === "succeeded" && row.verifiedAt !== null;

    if (
      row.purpose === "wallet_topup" &&
      row.recipientUserId === input.userId &&
      (row.status === "pending" || row.status === "processing")
    ) {
      pendingTopUpCount += 1;
    }

    if (isVerified && row.recipientUserId === input.userId) {
      credits += amountBig;
    }

    // Outgoing verified payments + in-flight withdrawals reduce spendable balance
    const isVerifiedOutgoing =
      isVerified &&
      row.purpose !== "wallet_topup" &&
      row.payerUserId === input.userId;

    const isReservedWithdrawal =
      row.purpose === "wallet_withdrawal" &&
      row.status === "processing" &&
      row.payerUserId === input.userId;

    if (isVerifiedOutgoing || isReservedWithdrawal) {
      debits += amountBig;
    }
  }

  const available = credits > debits ? credits - debits : 0n;

  return {
    asset,
    availableShannons: available.toString(10),
    availableFormatted: formatSmallestUnit(available.toString(10), 8),
    totalCreditsShannons: credits.toString(10),
    totalCreditsFormatted: formatSmallestUnit(credits.toString(10), 8),
    totalDebitsShannons: debits.toString(10),
    totalDebitsFormatted: formatSmallestUnit(debits.toString(10), 8),
    pendingTopUpCount,
  };
}

export interface VerifiedDriverConfirmationItem {
  id: string;
  amount: string;
  amountFormatted: string;
  asset: string;
  payerName: string;
  vehicleDisplayCode: string | null;
  vehiclePlateNumber: string | null;
  routeLabel: string | null;
  verifiedAtMs: number;
}

export interface DriverVerifiedConfirmationsResult {
  todayShannons: string;
  totalShannons: string;
  todayFormatted: string;
  totalFormatted: string;
  totalTripsCount: number;
  verifiedFares: VerifiedDriverConfirmationItem[];
  newConfirmations: VerifiedDriverConfirmationItem[];
}

export async function validateVehicleForFarePayment(
  input: { vehicleId: string; payerUserId: string },
  db: Database = defaultDb
) {
  const vehicle = await db.query.vehicles.findFirst({
    where: eq(vehicles.id, input.vehicleId),
    with: {
      driver: {
        columns: {
          id: true,
          fullName: true,
        },
      },
    },
  });

  if (!vehicle || !vehicle.isActive) {
    throw new Error("Selected vehicle is not available for fare payments.");
  }

  if (vehicle.driverUserId === input.payerUserId) {
    throw new Error("You cannot pay a fare to your own registered vehicle.");
  }

  return vehicle;
}

export async function getTransactionReceiptForUser(
  input: { transactionId: string; userId: string },
  db: Database = defaultDb
) {
  const tx = await db.query.transactions.findFirst({
    where: eq(transactions.id, input.transactionId),
    with: {
      vehicle: true,
      station: true,
      pump: true,
      payer: {
        columns: {
          id: true,
          fullName: true,
        },
      },
      recipient: {
        columns: {
          id: true,
          fullName: true,
        },
      },
    },
  });

  if (!tx) return null;

  if (
    tx.payerUserId !== input.userId &&
    tx.recipientUserId !== input.userId
  ) {
    return null;
  }

  return tx;
}

export async function getDriverVerifiedConfirmations(
  input: {
    driverUserId: string;
    sinceMs?: number;
    startOfDayMs?: number;
  },
  db: Database = defaultDb
): Promise<DriverVerifiedConfirmationsResult> {
  const startOfDay =
    input.startOfDayMs ??
    (() => {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      return d.getTime();
    })();

  // Strict trust invariant: only backend-verified succeeded fares appear here
  const rows = await db.query.transactions.findMany({
    where: and(
      eq(transactions.recipientUserId, input.driverUserId),
      eq(transactions.purpose, "transport_fare"),
      eq(transactions.status, "succeeded"),
      isNotNull(transactions.verifiedAt)
    ),
    orderBy: [desc(transactions.verifiedAt)],
    limit: 50,
    with: {
      payer: {
        columns: {
          id: true,
          fullName: true,
        },
      },
      vehicle: {
        columns: {
          displayCode: true,
          plateNumber: true,
          routeLabel: true,
        },
      },
    },
  });

  let totalShannons = 0n;
  let todayShannons = 0n;

  const verifiedFares: VerifiedDriverConfirmationItem[] = rows.map((row) => {
    const amountBig = BigInt(row.amount);
    totalShannons += amountBig;

    const verifiedAtMs = row.verifiedAt ? row.verifiedAt.getTime() : 0;
    if (verifiedAtMs >= startOfDay) {
      todayShannons += amountBig;
    }

    return {
      id: row.id,
      amount: row.amount,
      amountFormatted: formatCurrencyDisplay(row.amount, row.asset),
      asset: row.asset,
      payerName: row.payer.fullName,
      vehicleDisplayCode: row.vehicle?.displayCode ?? null,
      vehiclePlateNumber: row.vehicle?.plateNumber ?? null,
      routeLabel: row.vehicle?.routeLabel ?? null,
      verifiedAtMs,
    };
  });

  const sinceMs = input.sinceMs ?? 0;
  const newConfirmations =
    sinceMs > 0
      ? verifiedFares.filter((item) => item.verifiedAtMs > sinceMs)
      : [];

  return {
    todayShannons: totalShannons > 0n ? todayShannons.toString(10) : "0",
    totalShannons: totalShannons.toString(10),
    todayFormatted: formatCurrencyDisplay(todayShannons.toString(10), DEFAULT_ASSET),
    totalFormatted: formatCurrencyDisplay(totalShannons.toString(10), DEFAULT_ASSET),
    totalTripsCount: verifiedFares.length,
    verifiedFares,
    newConfirmations,
  };
}
