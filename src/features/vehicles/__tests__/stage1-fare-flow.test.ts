import { createClient } from "@libsql/client";
import { beforeEach, describe, expect, it } from "bun:test";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import {
  getDriverVerifiedConfirmations,
  validateVehicleForFarePayment,
} from "@/features/transactions/queries";
import {
  getNearbyActiveVehicles,
  upsertDriverVehicle,
} from "@/features/vehicles/service";
import * as schema from "@/lib/db/schema";
import { transactions, users } from "@/lib/db/schema";

async function createTestDb() {
  const client = createClient({ url: ":memory:" });
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });

  const now = new Date();
  await db.insert(users).values([
    {
      id: "enugu-driver-1",
      fullName: "Emeka Okafor",
      phone: "+2348010000101",
      email: "emeka@enugu.ng",
      passwordHash: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "enugu-passenger-1",
      fullName: "Adaeze Eze",
      phone: "+2348010000102",
      email: "adaeze@enugu.ng",
      passwordHash: null,
      createdAt: now,
      updatedAt: now,
    },
  ]);

  return { db, client };
}

describe("Stage 1 Enugu vehicle registration and fare flow", () => {
  let testDb: Awaited<ReturnType<typeof createTestDb>>;

  beforeEach(async () => {
    testDb = await createTestDb();
  });

  it("registers an Enugu vehicle and auto-provisions a simulated BLE beacon", async () => {
    const vehicle = await upsertDriverVehicle(
      {
        driverUserId: "enugu-driver-1",
        vehicleType: "keke",
        plateNumber: "enu 714 kk",
        displayCode: "kk-14",
        routeLabel: "Abakpa Nike → Old Park",
        defaultFareDisplay: "100",
      },
      testDb.db
    );

    expect(vehicle.plateNumber).toBe("ENU-714-KK");
    expect(vehicle.displayCode).toBe("KK-14");
    expect(vehicle.defaultFare).toBe("10000000000");
    expect(vehicle.devices.length).toBe(1);
    expect(vehicle.devices[0]?.isSimulated).toBe(true);
    expect(vehicle.devices[0]?.deviceCode).toContain("BLE-KK14");
  });

  it("discovers nearby Enugu vehicles and filters by code, plate, or route", async () => {
    await upsertDriverVehicle(
      {
        driverUserId: "enugu-driver-1",
        vehicleType: "keke",
        plateNumber: "ENU-482-KK",
        displayCode: "KK-42",
        routeLabel: "Ogbete Main Market → New Haven",
        defaultFareDisplay: "100",
      },
      testDb.db
    );

    const byCode = await getNearbyActiveVehicles(
      { searchQuery: "kk-42" },
      testDb.db
    );
    const byRoute = await getNearbyActiveVehicles(
      { searchQuery: "new haven" },
      testDb.db
    );
    const missing = await getNearbyActiveVehicles(
      { searchQuery: "nsukka" },
      testDb.db
    );

    expect(byCode.length).toBe(1);
    expect(byRoute.length).toBe(1);
    expect(missing.length).toBe(0);
  });

  it("blocks a driver from paying their own vehicle", async () => {
    const vehicle = await upsertDriverVehicle(
      {
        driverUserId: "enugu-driver-1",
        vehicleType: "keke",
        plateNumber: "ENU-482-KK",
        displayCode: "KK-42",
        routeLabel: "Ogbete Main Market → New Haven",
        defaultFareDisplay: "100",
      },
      testDb.db
    );

    let threwSelf = false;
    try {
      await validateVehicleForFarePayment(
        { vehicleId: vehicle.id, payerUserId: "enugu-driver-1" },
        testDb.db
      );
    } catch {
      threwSelf = true;
    }
    expect(threwSelf).toBe(true);

    const allowed = await validateVehicleForFarePayment(
      { vehicleId: vehicle.id, payerUserId: "enugu-passenger-1" },
      testDb.db
    );
    expect(allowed.id).toBe(vehicle.id);
  });

  it("returns only backend-verified succeeded fares and computes BigInt today/total sums", async () => {
    const vehicle = await upsertDriverVehicle(
      {
        driverUserId: "enugu-driver-1",
        vehicleType: "keke",
        plateNumber: "ENU-482-KK",
        displayCode: "KK-42",
        routeLabel: "Ogbete Main Market → New Haven",
        defaultFareDisplay: "100",
      },
      testDb.db
    );

    const now = Date.now();
    const yesterday = new Date(now - 36 * 60 * 60 * 1000);
    const today = new Date(now);
    const startOfToday = new Date(today);
    startOfToday.setHours(0, 0, 0, 0);

    await testDb.db.insert(transactions).values([
      {
        id: "tx-pending",
        idempotencyKey: "k-pending",
        payerUserId: "enugu-passenger-1",
        recipientUserId: "enugu-driver-1",
        purpose: "transport_fare",
        destinationType: "vehicle",
        vehicleId: vehicle.id,
        amount: "50000000000",
        asset: "CKB",
        status: "pending",
        verifiedAt: null,
        createdAt: today,
        updatedAt: today,
      },
      {
        id: "tx-failed",
        idempotencyKey: "k-failed",
        payerUserId: "enugu-passenger-1",
        recipientUserId: "enugu-driver-1",
        purpose: "transport_fare",
        destinationType: "vehicle",
        vehicleId: vehicle.id,
        amount: "50000000000",
        asset: "CKB",
        status: "failed",
        verifiedAt: null,
        createdAt: today,
        updatedAt: today,
      },
      {
        id: "tx-yesterday-ok",
        idempotencyKey: "k-yesterday",
        payerUserId: "enugu-passenger-1",
        recipientUserId: "enugu-driver-1",
        purpose: "transport_fare",
        destinationType: "vehicle",
        vehicleId: vehicle.id,
        amount: "10000000000", // 100 CKB
        asset: "CKB",
        status: "succeeded",
        verifiedAt: yesterday,
        createdAt: yesterday,
        updatedAt: yesterday,
      },
      {
        id: "tx-today-ok",
        idempotencyKey: "k-today",
        payerUserId: "enugu-passenger-1",
        recipientUserId: "enugu-driver-1",
        purpose: "transport_fare",
        destinationType: "vehicle",
        vehicleId: vehicle.id,
        amount: "15000000000", // 150 CKB
        asset: "CKB",
        status: "succeeded",
        verifiedAt: today,
        createdAt: today,
        updatedAt: today,
      },
    ]);

    const res = await getDriverVerifiedConfirmations(
      {
        driverUserId: "enugu-driver-1",
        startOfDayMs: startOfToday.getTime(),
      },
      testDb.db
    );

    expect(res.totalTripsCount).toBe(2);
    expect(res.todayFormatted).toBe("150");
    expect(res.totalFormatted).toBe("250");
    expect(res.verifiedFares.map((f) => f.id)).toEqual([
      "tx-today-ok",
      "tx-yesterday-ok",
    ]);
  });
});
