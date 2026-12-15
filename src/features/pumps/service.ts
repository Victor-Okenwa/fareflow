import { and, eq } from "drizzle-orm";
import { db as defaultDb, type Database } from "@/lib/db";
import {
  FUEL_LIFECYCLE_STATUSES,
  fuelTransactions,
  pumps,
  stations,
  userRoles,
  type FuelLifecycleStatus,
  type FuelType,
} from "@/lib/db/schema";
import { DEFAULT_ASSET, parseCurrencyInputToSmallest } from "@/lib/currencies";
import { generatePumpCode } from "./code";

export async function findPumpByQrCode(
  rawQrCode: string,
  db: Database = defaultDb
) {
  const qrCode = rawQrCode.trim().toUpperCase();
  if (!qrCode) {
    throw new Error("Please enter or scan a pump QR code (e.g. FF-NHV-P1).");
  }

  const pump = await db.query.pumps.findFirst({
    where: eq(pumps.qrCode, qrCode),
    with: {
      station: true,
    },
  });

  if (!pump || !pump.isActive || !pump.station.isActive) {
    throw new Error(`No active pump found for QR code "${qrCode}".`);
  }

  return pump;
}

export async function upsertStationPump(
  input: {
    pumpId?: string;
    managerUserId: string;
    stationId: string;
    pumpNumber: string;
    qrCode?: string;
    fuelType: FuelType;
    pricePerLitreDisplay: string;
    isActive?: boolean;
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
    throw new Error("Only a station manager can create or edit pumps.");
  }

  const station = await db.query.stations.findFirst({
    where: eq(stations.id, input.stationId),
  });
  if (!station) {
    throw new Error("Station not found.");
  }

  const pumpNumber = input.pumpNumber.trim();
  if (!pumpNumber) {
    throw new Error("Please enter a pump name or number (e.g. Pump 1).");
  }

  const qrCode =
    input.qrCode?.trim().toUpperCase().replace(/\s+/g, "-") ||
    generatePumpCode(station.name, pumpNumber);

  const pricePerLitre = parseCurrencyInputToSmallest(
    input.pricePerLitreDisplay,
    DEFAULT_ASSET
  );

  const existingByQr = await db.query.pumps.findFirst({
    where: eq(pumps.qrCode, qrCode),
  });
  if (existingByQr && existingByQr.id !== input.pumpId) {
    throw new Error(`Pump QR code "${qrCode}" is already in use.`);
  }

  const now = new Date();
  if (input.pumpId) {
    const existing = await db.query.pumps.findFirst({
      where: and(
        eq(pumps.id, input.pumpId),
        eq(pumps.stationId, input.stationId)
      ),
    });
    if (!existing) {
      throw new Error("Pump not found on this station.");
    }

    const [updated] = await db
      .update(pumps)
      .set({
        pumpNumber,
        qrCode,
        fuelType: input.fuelType,
        pricePerLitre,
        isActive: input.isActive ?? existing.isActive,
        updatedAt: now,
      })
      .where(eq(pumps.id, existing.id))
      .returning();

    return updated;
  }

  const [created] = await db
    .insert(pumps)
    .values({
      stationId: input.stationId,
      pumpNumber,
      qrCode,
      fuelType: input.fuelType,
      pricePerLitre,
      isActive: input.isActive ?? true,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  return created;
}

export async function createFuelTransactionSession(
  input: {
    pumpId: string;
    driverUserId: string;
    expectedAmountDisplay: string;
    litresDispensed?: string;
    initialStatus?: "initiated" | "dispensing" | "dispensed";
    attendantUserId?: string;
    notes?: string;
  },
  db: Database = defaultDb
) {
  const pump = await db.query.pumps.findFirst({
    where: eq(pumps.id, input.pumpId),
    with: { station: true },
  });

  if (!pump || !pump.isActive || !pump.station.isActive) {
    throw new Error("Selected pump is not active.");
  }

  if (pump.station.ownerUserId === input.driverUserId) {
    throw new Error("Station owners cannot pay their own filling station.");
  }

  const expectedAmount = parseCurrencyInputToSmallest(
    input.expectedAmountDisplay,
    DEFAULT_ASSET
  );

  const lifecycleStatus = input.initialStatus ?? "initiated";
  const now = new Date();

  const [created] = await db
    .insert(fuelTransactions)
    .values({
      stationId: pump.stationId,
      pumpId: pump.id,
      driverUserId: input.driverUserId,
      attendantUserId: input.attendantUserId ?? null,
      fuelType: pump.fuelType,
      unitPricePerLitre: pump.pricePerLitre ?? null,
      litresDispensed: input.litresDispensed?.trim() || null,
      expectedAmount,
      dispensedAmount:
        lifecycleStatus === "dispensed" ? expectedAmount : null,
      lifecycleStatus,
      notes: input.notes?.trim() || null,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  return { fuelTransaction: created, pump, station: pump.station };
}

export async function advanceFuelTransactionLifecycle(
  input: {
    fuelTransactionId: string;
    stationId: string;
    actorUserId: string;
    nextStatus: FuelLifecycleStatus;
    dispensedAmountDisplay?: string;
    litresDispensed?: string;
    notes?: string;
  },
  db: Database = defaultDb
) {
  if (!(FUEL_LIFECYCLE_STATUSES as readonly string[]).includes(input.nextStatus)) {
    throw new Error("Invalid fuel transaction status.");
  }

  const staffRole = await db.query.userRoles.findFirst({
    where: and(
      eq(userRoles.userId, input.actorUserId),
      eq(userRoles.stationId, input.stationId)
    ),
  });

  if (
    !staffRole ||
    (staffRole.role !== "station_cashier" &&
      staffRole.role !== "station_manager")
  ) {
    throw new Error("Only station staff can update pump fueling status.");
  }

  const existing = await db.query.fuelTransactions.findFirst({
    where: and(
      eq(fuelTransactions.id, input.fuelTransactionId),
      eq(fuelTransactions.stationId, input.stationId)
    ),
  });

  if (!existing) {
    throw new Error("Fuel transaction not found for this station.");
  }

  if (input.nextStatus === "cancelled" && existing.transactionId) {
    throw new Error(
      "Cannot cancel a fuel transaction that already has a payment. Issue a refund instead."
    );
  }

  const dispensedAmount = input.dispensedAmountDisplay?.trim()
    ? parseCurrencyInputToSmallest(input.dispensedAmountDisplay, DEFAULT_ASSET)
    : existing.dispensedAmount;

  const [updated] = await db
    .update(fuelTransactions)
    .set({
      lifecycleStatus: input.nextStatus,
      attendantUserId: input.actorUserId,
      dispensedAmount,
      litresDispensed:
        input.litresDispensed?.trim() ?? existing.litresDispensed,
      notes: input.notes?.trim() ?? existing.notes,
      updatedAt: new Date(),
    })
    .where(eq(fuelTransactions.id, existing.id))
    .returning();

  return updated;
}
