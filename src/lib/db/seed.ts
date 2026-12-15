import { scryptSync } from "node:crypto";
import { and, eq, ne, sql } from "drizzle-orm";
import { generateVehicleDisplayCode } from "@/features/vehicles/constants";
import {
  client,
  db,
  devices,
  driverProfiles,
  pumps,
  stations,
  userRoles,
  users,
  vehicles,
} from "./index";

const DEMO_SALT = "fareflow-demo-salt-v1";
const DEMO_PASSWORD = "fareflow-demo-2026";

function hashDemoPassword(password: string): string {
  const derived = scryptSync(password, DEMO_SALT, 64).toString("hex");
  return `${DEMO_SALT}:${derived}`;
}

async function seed() {
  const passwordHash = hashDemoPassword(DEMO_PASSWORD);
  const now = new Date();

  console.log("Seeding FareFlow Enugu demo records...");

  await db
    .insert(users)
    .values([
      {
        id: "demo-user-tunde",
        fullName: "Tunde Adeyemi",
        phone: "+2348010000001",
        email: "tunde.passenger@demo.fareflow.ng",
        passwordHash,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "demo-user-emeka",
        fullName: "Emeka Okafor",
        phone: "+2348010000002",
        email: "emeka.driver@demo.fareflow.ng",
        passwordHash,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "demo-user-amina",
        fullName: "Amina Bello",
        phone: "+2348010000003",
        email: "amina.manager@demo.fareflow.ng",
        passwordHash,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "demo-user-chidi",
        fullName: "Chidi Nwosu",
        phone: "+2348010000004",
        email: "chidi.cashier@demo.fareflow.ng",
        passwordHash,
        createdAt: now,
        updatedAt: now,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(stations)
    .values({
      id: "demo-station-newhaven",
      name: "FareFlow Demo Station — New Haven",
      address: "24 Chime Avenue, New Haven",
      city: "Enugu",
      ownerUserId: "demo-user-amina",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: stations.id,
      set: {
        name: "FareFlow Demo Station — New Haven",
        address: "24 Chime Avenue, New Haven",
        city: "Enugu",
        updatedAt: now,
      },
    });

  // Remove any legacy demo station owned by Amina outside New Haven
  const legacyStations = await db.query.stations.findMany({
    where: and(
      eq(stations.ownerUserId, "demo-user-amina"),
      ne(stations.id, "demo-station-newhaven")
    ),
  });
  for (const legacy of legacyStations) {
    await db.delete(devices).where(eq(devices.stationId, legacy.id));
    await db.delete(pumps).where(eq(pumps.stationId, legacy.id));
  }

  await db
    .insert(userRoles)
    .values([
      {
        id: "demo-role-tunde-passenger",
        userId: "demo-user-tunde",
        role: "passenger",
        createdAt: now,
      },
      {
        id: "demo-role-emeka-driver",
        userId: "demo-user-emeka",
        role: "driver",
        createdAt: now,
      },
      {
        id: "demo-role-emeka-passenger",
        userId: "demo-user-emeka",
        role: "passenger",
        createdAt: now,
      },
      {
        id: "demo-role-amina-manager",
        userId: "demo-user-amina",
        role: "station_manager",
        stationId: "demo-station-newhaven",
        createdAt: now,
      },
      {
        id: "demo-role-chidi-cashier",
        userId: "demo-user-chidi",
        role: "station_cashier",
        stationId: "demo-station-newhaven",
        createdAt: now,
      },
    ])
    .onConflictDoUpdate({
      target: userRoles.id,
      set: {
        stationId: "demo-station-newhaven",
      },
    });

  // Ensure Tunde/Emeka roles stay unscoped (stationId null) after bulk onConflictDoUpdate above
  await db
    .update(userRoles)
    .set({ stationId: null })
    .where(eq(userRoles.userId, "demo-user-tunde"));
  await db
    .update(userRoles)
    .set({ stationId: null })
    .where(eq(userRoles.userId, "demo-user-emeka"));

  for (const legacy of legacyStations) {
    await db.delete(stations).where(eq(stations.id, legacy.id));
  }

  await db
    .insert(driverProfiles)
    .values({
      id: "demo-driver-profile-emeka",
      userId: "demo-user-emeka",
      licenseNumber: "ENU-DEMO-90421",
      isVerified: true,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: driverProfiles.id,
      set: {
        licenseNumber: "ENU-DEMO-90421",
        updatedAt: now,
      },
    });

  // Migrate any legacy 'shuttle' vehicle rows to 'okada'
  await db.run(
    sql`UPDATE vehicles SET vehicle_type = 'okada' WHERE vehicle_type = 'shuttle'`
  );

  const demoKekePlate = "ENU-482-KK";
  const demoKekeCode = generateVehicleDisplayCode("keke", demoKekePlate);

  await db
    .insert(vehicles)
    .values({
      id: "demo-vehicle-keke-42",
      driverUserId: "demo-user-emeka",
      vehicleType: "keke",
      plateNumber: demoKekePlate,
      displayCode: demoKekeCode,
      routeLabel: "Ogbete Main Market → New Haven",
      // ₦200 in 8-decimal base units
      defaultFare: "20000000000",
      asset: "NGN",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: vehicles.id,
      set: {
        plateNumber: demoKekePlate,
        displayCode: demoKekeCode,
        routeLabel: "Ogbete Main Market → New Haven",
        defaultFare: "20000000000",
        asset: "NGN",
        isActive: true,
        updatedAt: now,
      },
    });

  await db
    .insert(pumps)
    .values([
      {
        id: "demo-pump-nhv-1",
        stationId: "demo-station-newhaven",
        pumpNumber: "Pump 1",
        qrCode: "FF-NHV-P1",
        fuelType: "PMS",
        // ₦950/L in 8-decimal base units (demo unit rate)
        pricePerLitre: "95000000000",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "demo-pump-nhv-2",
        stationId: "demo-station-newhaven",
        pumpNumber: "Pump 2",
        qrCode: "FF-NHV-P2",
        fuelType: "AGO",
        // ₦1,150/L in 8-decimal base units (demo unit rate)
        pricePerLitre: "115000000000",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    ])
    .onConflictDoUpdate({
      target: pumps.id,
      set: {
        stationId: "demo-station-newhaven",
        pricePerLitre: sql`excluded.price_per_litre`,
        updatedAt: now,
      },
    });

  await db
    .insert(devices)
    .values([
      {
        id: "demo-device-keke-42",
        deviceCode: "BLE-KEKE-042",
        deviceType: "vehicle_beacon",
        vehicleId: "demo-vehicle-keke-42",
        isSimulated: true,
        status: "online",
        lastSeenAt: now,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "demo-device-station-nhv",
        deviceCode: "BLE-STN-NHV-01",
        deviceType: "station_beacon",
        stationId: "demo-station-newhaven",
        isSimulated: true,
        status: "online",
        lastSeenAt: now,
        createdAt: now,
        updatedAt: now,
      },
    ])
    .onConflictDoUpdate({
      target: devices.id,
      set: {
        status: "online",
        lastSeenAt: now,
        updatedAt: now,
      },
    });

  console.log(
    `Demo seed complete (4 demo users, 1 multi-role driver, 1 Keke ${demoKekePlate} / ${demoKekeCode} + simulated beacon, 1 New Haven demo station + 2 pumps + simulated beacon).`
  );
}

seed()
  .catch((error) => {
    console.error("Failed to seed database:", error);
    process.exitCode = 1;
  })
  .finally(() => {
    client.close();
  });
