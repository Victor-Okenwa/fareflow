import { createClient } from "@libsql/client";
import { beforeEach, describe, expect, it } from "bun:test";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import {
  getDriverVerifiedConfirmations,
  validateVehicleForFarePayment,
} from "@/features/transactions/queries";
import {
  generateVehicleDisplayCode,
  validateAndNormalizePlateNumber,
} from "@/features/vehicles/constants";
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
      id: "driver-1",
      fullName: "Emeka Okafor",
      phone: "+2348010000101",
      email: "emeka@fareflow.ng",
      passwordHash: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "passenger-1",
      fullName: "Adaeze Eze",
      phone: "+2348010000102",
      email: "adaeze@fareflow.ng",
      passwordHash: null,
      createdAt: now,
      updatedAt: now,
    },
  ]);

  return { db, client };
}

describe("Stage 1 vehicle registration, short-code generation, and fare flow", () => {
  let testDb: Awaited<ReturnType<typeof createTestDb>>;

  beforeEach(async () => {
    testDb = await createTestDb();
  });

  it("auto-generates short codes for Keke (KK), Bus (BS), Taxi (TX), and Okada (OK) from characters after the first dash", () => {
    expect(generateVehicleDisplayCode("keke", "ENU-482-KK")).toBe("KK-482KK");
    expect(generateVehicleDisplayCode("bus", "NSK-104-BC")).toBe("BS-104BC");
    expect(generateVehicleDisplayCode("taxi", "UDI-77-QA")).toBe("TX-77QA");
    expect(generateVehicleDisplayCode("okada", "AGB-905-M")).toBe("OK-905M");
    expect(generateVehicleDisplayCode("keke", " enu - 42 ")).toBe("KK-42");
  });

  it("enforces at least one dash in plate numbers with characters before and after", () => {
    expect(() => validateAndNormalizePlateNumber("ENU 714 KK")).toThrow(
      /at least one dash/i
    );
    expect(() => validateAndNormalizePlateNumber("ENU714KK")).toThrow(
      /at least one dash/i
    );
    expect(() => validateAndNormalizePlateNumber("-714-KK")).toThrow(
      /before and after/i
    );
    expect(() => validateAndNormalizePlateNumber("ENU---")).toThrow(
      /before and after/i
    );
  });

  it("registers a vehicle with auto-generated short code and provisions a simulated BLE beacon", async () => {
    const vehicle = await upsertDriverVehicle(
      {
        driverUserId: "driver-1",
        vehicleType: "okada",
        plateNumber: "enu - 714 - ok",
        routeLabel: "Abakpa Nike → Old Park",
        defaultFareDisplay: "100",
      },
      testDb.db
    );

    expect(vehicle.plateNumber).toBe("ENU-714-OK");
    expect(vehicle.displayCode).toBe("OK-714OK");
    expect(vehicle.defaultFare).toBe("10000000000");
    expect(vehicle.devices.length).toBe(1);
    expect(vehicle.devices[0]?.isSimulated).toBe(true);
    expect(vehicle.devices[0]?.deviceCode).toContain("BLE-OK714OK");
  });

  it("rejects vehicle registration when plate number has no dash", async () => {
    let rejected = false;
    try {
      await upsertDriverVehicle(
        {
          driverUserId: "driver-1",
          vehicleType: "keke",
          plateNumber: "ENU 714 KK",
          routeLabel: "Abakpa Nike → Old Park",
          defaultFareDisplay: "100",
        },
        testDb.db
      );
    } catch {
      rejected = true;
    }
    expect(rejected).toBe(true);
  });

  it("discovers nearby vehicles and filters by auto-generated code, plate, or route", async () => {
    await upsertDriverVehicle(
      {
        driverUserId: "driver-1",
        vehicleType: "keke",
        plateNumber: "ENU-482-KK",
        routeLabel: "Ogbete Main Market → New Haven",
        defaultFareDisplay: "100",
      },
      testDb.db
    );

    const byCode = await getNearbyActiveVehicles(
      { searchQuery: "kk-482kk" },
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
        driverUserId: "driver-1",
        vehicleType: "keke",
        plateNumber: "ENU-482-KK",
        routeLabel: "Ogbete Main Market → New Haven",
        defaultFareDisplay: "100",
      },
      testDb.db
    );

    let threwSelf = false;
    try {
      await validateVehicleForFarePayment(
        { vehicleId: vehicle.id, payerUserId: "driver-1" },
        testDb.db
      );
    } catch {
      threwSelf = true;
    }
    expect(threwSelf).toBe(true);

    const allowed = await validateVehicleForFarePayment(
      { vehicleId: vehicle.id, payerUserId: "passenger-1" },
      testDb.db
    );
    expect(allowed.id).toBe(vehicle.id);
  });

  it("returns only backend-verified succeeded fares and computes BigInt today/total sums", async () => {
    const vehicle = await upsertDriverVehicle(
      {
        driverUserId: "driver-1",
        vehicleType: "keke",
        plateNumber: "ENU-482-KK",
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
        payerUserId: "passenger-1",
        recipientUserId: "driver-1",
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
        payerUserId: "passenger-1",
        recipientUserId: "driver-1",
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
        payerUserId: "passenger-1",
        recipientUserId: "driver-1",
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
        payerUserId: "passenger-1",
        recipientUserId: "driver-1",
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
        driverUserId: "driver-1",
        startOfDayMs: startOfToday.getTime(),
      },
      testDb.db
    );

    expect(res.totalTripsCount).toBe(2);
    expect(res.todayFormatted).toBe("₦150");
    expect(res.totalFormatted).toBe("₦250");
    expect(res.verifiedFares.map((f) => f.id)).toEqual([
      "tx-today-ok",
      "tx-yesterday-ok",
    ]);
  });
});
