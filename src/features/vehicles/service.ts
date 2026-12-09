import { desc, eq } from "drizzle-orm";
import { db as defaultDb, type Database } from "@/lib/db";
import {
  devices,
  vehicles,
  type VehicleType,
} from "@/lib/db/schema";
import { parseDisplayUnitToSmallest } from "@/lib/fiber/hex";
import { VEHICLE_CODE_PREFIX } from "./constants";

export interface UpsertDriverVehicleInput {
  vehicleId?: string;
  driverUserId: string;
  vehicleType: VehicleType;
  plateNumber: string;
  displayCode?: string;
  routeLabel: string;
  defaultFareDisplay: string;
  isActive?: boolean;
}

export interface VehicleWithDevices {
  id: string;
  driverUserId: string;
  vehicleType: VehicleType;
  plateNumber: string;
  displayCode: string;
  routeLabel: string | null;
  defaultFare: string;
  asset: string;
  isActive: boolean;
  devices: Array<{
    id: string;
    deviceCode: string;
    isSimulated: boolean;
    status: "online" | "offline";
  }>;
}

export interface NearbyVehicleItem extends VehicleWithDevices {
  driver: {
    id: string;
    fullName: string;
  };
}

function normalizePlateNumber(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "-");
}

function deriveDisplayCode(
  rawDisplayCode: string | undefined,
  vehicleType: VehicleType,
  plateNumber: string
): string {
  const cleaned = rawDisplayCode?.trim().toUpperCase().replace(/\s+/g, "-");
  if (cleaned) return cleaned;

  const prefix = VEHICLE_CODE_PREFIX[vehicleType];
  const digits = plateNumber.replace(/\D/g, "").slice(0, 3);
  const suffix = digits || crypto.randomUUID().slice(0, 3).toUpperCase();
  return `${prefix}-${suffix}`;
}

export async function upsertDriverVehicle(
  input: UpsertDriverVehicleInput,
  db: Database = defaultDb
): Promise<VehicleWithDevices> {
  const plateNumber = normalizePlateNumber(input.plateNumber);
  if (plateNumber.length < 4) {
    throw new Error("Please enter a valid Enugu plate number (e.g. ENU-482-KK).");
  }

  const routeLabel = input.routeLabel.trim();
  if (!routeLabel) {
    throw new Error("Please enter or select your Enugu route.");
  }

  const defaultFare = parseDisplayUnitToSmallest(input.defaultFareDisplay, 8);
  const displayCode = deriveDisplayCode(
    input.displayCode,
    input.vehicleType,
    plateNumber
  );
  const now = new Date();

  const existingByPlate = await db.query.vehicles.findFirst({
    where: eq(vehicles.plateNumber, plateNumber),
  });

  if (existingByPlate && existingByPlate.id !== input.vehicleId) {
    throw new Error("A vehicle with this plate number is already registered.");
  }

  if (input.vehicleId) {
    const existing = await db.query.vehicles.findFirst({
      where: eq(vehicles.id, input.vehicleId),
    });
    if (!existing || existing.driverUserId !== input.driverUserId) {
      throw new Error("Vehicle not found on your driver account.");
    }

    await db
      .update(vehicles)
      .set({
        vehicleType: input.vehicleType,
        plateNumber,
        displayCode,
        routeLabel,
        defaultFare,
        isActive: input.isActive ?? existing.isActive,
        updatedAt: now,
      })
      .where(eq(vehicles.id, existing.id));

    const updated = await db.query.vehicles.findFirst({
      where: eq(vehicles.id, existing.id),
      with: { devices: true },
    });

    if (!updated) {
      throw new Error("Failed to load updated vehicle.");
    }

    return updated;
  }

  const [created] = await db
    .insert(vehicles)
    .values({
      driverUserId: input.driverUserId,
      vehicleType: input.vehicleType,
      plateNumber,
      displayCode,
      routeLabel,
      defaultFare,
      asset: "CKB",
      isActive: input.isActive ?? true,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  const cleanCode = displayCode.replace(/[^A-Z0-9]/g, "") || "VEH";
  const beaconCode = `BLE-${cleanCode}-${crypto
    .randomUUID()
    .slice(0, 4)
    .toUpperCase()}`;

  await db.insert(devices).values({
    deviceCode: beaconCode,
    deviceType: "vehicle_beacon",
    vehicleId: created.id,
    isSimulated: true,
    status: "online",
    lastSeenAt: now,
    createdAt: now,
    updatedAt: now,
  });

  const hydrated = await db.query.vehicles.findFirst({
    where: eq(vehicles.id, created.id),
    with: { devices: true },
  });

  if (!hydrated) {
    throw new Error("Failed to load newly created vehicle.");
  }

  return hydrated;
}

export async function getNearbyActiveVehicles(
  options?: { searchQuery?: string },
  db: Database = defaultDb
): Promise<NearbyVehicleItem[]> {
  const rows = await db.query.vehicles.findMany({
    where: eq(vehicles.isActive, true),
    orderBy: [desc(vehicles.updatedAt)],
    with: {
      driver: {
        columns: {
          id: true,
          fullName: true,
        },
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

  const query = options?.searchQuery?.trim().toLowerCase();
  if (!query) return rows;

  return rows.filter((v) => {
    return (
      v.displayCode.toLowerCase().includes(query) ||
      v.plateNumber.toLowerCase().includes(query) ||
      (v.routeLabel?.toLowerCase().includes(query) ?? false) ||
      v.driver.fullName.toLowerCase().includes(query)
    );
  });
}

export async function getDriverVehiclesWithBeacons(
  driverUserId: string,
  db: Database = defaultDb
): Promise<VehicleWithDevices[]> {
  return db.query.vehicles.findMany({
    where: eq(vehicles.driverUserId, driverUserId),
    orderBy: [desc(vehicles.updatedAt)],
    with: {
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
