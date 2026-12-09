import { and, desc, eq, isNotNull } from "drizzle-orm";
import { db as defaultDb, type Database } from "@/lib/db";
import { transactions, vehicles } from "@/lib/db/schema";
import { formatSmallestUnit } from "@/lib/fiber/hex";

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
      amountFormatted: formatSmallestUnit(row.amount, 8),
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
    todayFormatted: formatSmallestUnit(todayShannons.toString(10), 8),
    totalFormatted: formatSmallestUnit(totalShannons.toString(10), 8),
    totalTripsCount: verifiedFares.length,
    verifiedFares,
    newConfirmations,
  };
}
