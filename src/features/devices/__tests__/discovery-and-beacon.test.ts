import { createClient } from "@libsql/client";
import { beforeEach, describe, expect, it } from "bun:test";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { buildWokwiSerialCommand } from "@/features/devices/beacon-payload";
import {
  resolveStationMapPosition,
  resolveVehicleMapPosition,
} from "@/features/discovery/map-coordinates";
import { scanSimulatedNearbyVehicles } from "@/features/discovery/service";
import { upsertDriverVehicle } from "@/features/vehicles/service";
import * as schema from "@/lib/db/schema";
import { users } from "@/lib/db/schema";

async function createTestDb() {
  const client = createClient({ url: ":memory:" });
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });

  const now = new Date();
  await db.insert(users).values([
    {
      id: "driver-a",
      fullName: "Emeka Okafor",
      phone: "+2348010000201",
      email: "emeka.ble@fareflow.ng",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "driver-b",
      fullName: "Chinedu Eze",
      phone: "+2348010000202",
      email: "chinedu.ble@fareflow.ng",
      createdAt: now,
      updatedAt: now,
    },
  ]);

  return { db, client };
}

describe("Category 5 Simulated BLE discovery and Wokwi beacon bridge", () => {
  let testDb: Awaited<ReturnType<typeof createTestDb>>;

  beforeEach(async () => {
    testDb = await createTestDb();
  });

  it("S1: builds ASCII-safe CONFIRM|<CODE>|NGN ...|<REF> payload only for verified succeeded transactions", () => {
    const cmd = buildWokwiSerialCommand({
      id: "9a21c4ff-1111-4444-8888-1234567890ab",
      status: "succeeded",
      verifiedAt: new Date(),
      amount: "20000000000", // ₦200.00
      asset: "NGN",
      vehicleDisplayCode: "KK-482KK",
    });

    expect(cmd).toBe("CONFIRM|KK-482KK|NGN 200.00|FF-9A21C4");
  });

  it("S2: blocks CONFIRM payload generation for pending, processing, failed, or unverified payments", () => {
    expect(
      buildWokwiSerialCommand({
        id: "tx-pending",
        status: "pending",
        verifiedAt: null,
        amount: "20000000000",
        asset: "NGN",
        vehicleDisplayCode: "KK-482KK",
      })
    ).toBeNull();

    expect(
      buildWokwiSerialCommand({
        id: "tx-failed",
        status: "failed",
        verifiedAt: new Date(),
        amount: "20000000000",
        asset: "NGN",
        vehicleDisplayCode: "KK-482KK",
      })
    ).toBeNull();

    expect(
      buildWokwiSerialCommand({
        id: "tx-no-verified-at",
        status: "succeeded",
        verifiedAt: null,
        amount: "20000000000",
        asset: "NGN",
        vehicleDisplayCode: "KK-482KK",
      })
    ).toBeNull();
  });

  it("S4: discovers multiple simulated BLE beacons with distinct short codes & plates for disambiguation", async () => {
    await upsertDriverVehicle(
      {
        driverUserId: "driver-a",
        vehicleType: "keke",
        plateNumber: "ENU-482-KK",
        routeLabel: "Ogbete Main Market → New Haven",
        defaultFareDisplay: "200",
      },
      testDb.db
    );
    await upsertDriverVehicle(
      {
        driverUserId: "driver-b",
        vehicleType: "keke",
        plateNumber: "ENU-915-AA",
        routeLabel: "Holy Ghost Park → Independence Layout",
        defaultFareDisplay: "250",
      },
      testDb.db
    );

    const discovered = await scanSimulatedNearbyVehicles({}, testDb.db);
    expect(discovered.length).toBe(2);
    expect(discovered.every((v) => v.isSimulatedBle === true)).toBe(true);
    expect(discovered.every((v) => Boolean(v.beaconCode))).toBe(true);
    expect(discovered.map((v) => v.displayCode).sort()).toEqual([
      "KK-482KK",
      "KK-915AA",
    ]);
  });

  it("resolves deterministic Enugu coordinates for driver beacons and filling stations", () => {
    const v1 = resolveVehicleMapPosition({
      id: "veh-1",
      routeLabel: "Ogbete Main Market → New Haven",
    });
    const v2 = resolveVehicleMapPosition({
      id: "veh-2",
      routeLabel: "Ogbete Main Market → New Haven",
    });
    const stn = resolveStationMapPosition({
      id: "demo-station-newhaven",
      name: "FareFlow Demo Station — New Haven",
      address: "24 Chime Avenue, New Haven",
    });

    expect(v1.isSimulatedLocation).toBe(true);
    expect(v1.lat > 6.3).toBe(true);
    expect(v1.lng > 7.4).toBe(true);
    expect(v1.lat).not.toBe(v2.lat);
    expect(stn.areaLabel).toBe("New Haven");
  });
});
