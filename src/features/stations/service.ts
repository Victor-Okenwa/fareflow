import { and, desc, eq, isNotNull } from "drizzle-orm";
import { db as defaultDb, type Database } from "@/lib/db";
import {
  fuelTransactions,
  pumps,
  refunds,
  stations,
  userRoles,
  users,
} from "@/lib/db/schema";
import { DEFAULT_ASSET, formatCurrencyDisplay } from "@/lib/currencies";

export async function getActiveStationsWithPumps(db: Database = defaultDb) {
  return db.query.stations.findMany({
    where: eq(stations.isActive, true),
    limit: 5,
    with: {
      pumps: {
        where: eq(pumps.isActive, true),
      },
      devices: {
        columns: {
          id: true,
          deviceCode: true,
          isSimulated: true,
          status: true,
        },
      },
    },
  });
}

export async function getStationStaff(
  stationId: string,
  db: Database = defaultDb
) {
  return db.query.userRoles.findMany({
    where: eq(userRoles.stationId, stationId),
    with: {
      user: {
        columns: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
        },
      },
    },
  });
}

export async function assignStationCashierByEmail(
  input: {
    managerUserId: string;
    stationId: string;
    email: string;
  },
  db: Database = defaultDb
) {
  const email = input.email.trim().toLowerCase();
  if (!email) {
    throw new Error("Please enter the cashier's email address.");
  }

  const managerRole = await db.query.userRoles.findFirst({
    where: and(
      eq(userRoles.userId, input.managerUserId),
      eq(userRoles.role, "station_manager"),
      eq(userRoles.stationId, input.stationId)
    ),
  });

  if (!managerRole) {
    throw new Error("Only a station manager can assign station cashiers.");
  }

  const targetUser = await db.query.users.findFirst({
    where: eq(users.email, email),
  });

  if (!targetUser) {
    throw new Error(
      `No FareFlow account found for "${email}". Ask them to sign in first.`
    );
  }

  const existing = await db.query.userRoles.findFirst({
    where: and(
      eq(userRoles.userId, targetUser.id),
      eq(userRoles.role, "station_cashier"),
      eq(userRoles.stationId, input.stationId)
    ),
  });

  if (existing) {
    throw new Error(`${targetUser.fullName} is already a cashier here.`);
  }

  const [created] = await db
    .insert(userRoles)
    .values({
      userId: targetUser.id,
      role: "station_cashier",
      stationId: input.stationId,
      createdAt: new Date(),
    })
    .returning();

  return { role: created, user: targetUser };
}

export async function removeStationCashier(
  input: {
    managerUserId: string;
    stationId: string;
    roleId: string;
  },
  db: Database = defaultDb
) {
  const managerRole = await db.query.userRoles.findFirst({
    where: and(
      eq(userRoles.userId, input.managerUserId),
      eq(userRoles.role, "station_manager"),
      eq(userRoles.stationId, input.stationId)
    ),
  });

  if (!managerRole) {
    throw new Error("Only a station manager can remove station cashiers.");
  }

  const target = await db.query.userRoles.findFirst({
    where: and(
      eq(userRoles.id, input.roleId),
      eq(userRoles.stationId, input.stationId),
      eq(userRoles.role, "station_cashier")
    ),
  });

  if (!target) {
    throw new Error("Cashier assignment not found on this station.");
  }

  await db.delete(userRoles).where(eq(userRoles.id, target.id));
}

export async function getStationOperationsSnapshot(
  stationId: string,
  db: Database = defaultDb
) {
  const [stationPumps, stationFuelTxs, stationPayments, stationRefunds] =
    await Promise.all([
      db.query.pumps.findMany({
        where: eq(pumps.stationId, stationId),
      }),
      db.query.fuelTransactions.findMany({
        where: eq(fuelTransactions.stationId, stationId),
        orderBy: [desc(fuelTransactions.createdAt)],
        limit: 30,
        with: {
          pump: true,
          driver: { columns: { id: true, fullName: true } },
          transaction: true,
        },
      }),
      db.query.transactions.findMany({
        where: and(
          eq(
            // @ts-expect-error Drizzle column type
            undefined,
            undefined
          )
        ),
      }).catch(() => []),
      db.query.refunds.findMany({
        where: eq(refunds.stationId, stationId),
        orderBy: [desc(refunds.createdAt)],
        limit: 30,
        with: {
          originalTransaction: {
            with: {
              payer: { columns: { id: true, fullName: true } },
              pump: true,
            },
          },
          initiatedBy: { columns: { id: true, fullName: true } },
        },
      }),
    ]);

  void stationPayments;

  const fuelPayments = await db.query.transactions.findMany({
    where: and(
      eq(
        (await import("@/lib/db/schema")).transactions.stationId,
        stationId
      ),
      eq(
        (await import("@/lib/db/schema")).transactions.purpose,
        "fuel_payment"
      )
    ),
    orderBy: [desc((await import("@/lib/db/schema")).transactions.createdAt)],
    limit: 30,
    with: {
      pump: true,
      payer: { columns: { id: true, fullName: true } },
    },
  });

  const verifiedSalesSmallest = fuelPayments
    .filter((tx) => tx.status === "succeeded" && tx.verifiedAt !== null)
    .reduce((sum, tx) => sum + BigInt(tx.amount), 0n);

  const verifiedRefundedSmallest = stationRefunds
    .filter((r) => r.status === "succeeded")
    .reduce((sum, r) => sum + BigInt(r.amount), 0n);

  const netSalesSmallest =
    verifiedSalesSmallest > verifiedRefundedSmallest
      ? verifiedSalesSmallest - verifiedRefundedSmallest
      : 0n;

  return {
    pumps: stationPumps,
    fuelTransactions: stationFuelTxs,
    fuelPayments,
    refunds: stationRefunds,
    verifiedSalesSmallest: verifiedSalesSmallest.toString(10),
    verifiedSalesFormatted: formatCurrencyDisplay(
      verifiedSalesSmallest.toString(10),
      DEFAULT_ASSET
    ),
    verifiedRefundedSmallest: verifiedRefundedSmallest.toString(10),
    verifiedRefundedFormatted: formatCurrencyDisplay(
      verifiedRefundedSmallest.toString(10),
      DEFAULT_ASSET
    ),
    netSalesSmallest: netSalesSmallest.toString(10),
    netSalesFormatted: formatCurrencyDisplay(
      netSalesSmallest.toString(10),
      DEFAULT_ASSET
    ),
  };
}
