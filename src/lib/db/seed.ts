import { scryptSync } from "node:crypto";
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

  console.log("Seeding FareFlow demo records...");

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
      id: "demo-station-yaba",
      name: "FareFlow Demo Station — Yaba",
      address: "14 Herbert Macaulay Way, Yaba",
      city: "Lagos",
      ownerUserId: "demo-user-amina",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing();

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
        stationId: "demo-station-yaba",
        createdAt: now,
      },
      {
        id: "demo-role-chidi-cashier",
        userId: "demo-user-chidi",
        role: "station_cashier",
        stationId: "demo-station-yaba",
        createdAt: now,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(driverProfiles)
    .values({
      id: "demo-driver-profile-emeka",
      userId: "demo-user-emeka",
      licenseNumber: "LAG-DEMO-90421",
      isVerified: true,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing();

  await db
    .insert(vehicles)
    .values({
      id: "demo-vehicle-keke-42",
      driverUserId: "demo-user-emeka",
      vehicleType: "keke",
      plateNumber: "LAG-482-KK",
      displayCode: "KK-42",
      routeLabel: "Yaba → Oshodi",
      // 100 CKB in shannons (1 CKB = 100,000,000 shannons)
      defaultFare: "10000000000",
      asset: "CKB",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing();

  await db
    .insert(pumps)
    .values([
      {
        id: "demo-pump-yaba-1",
        stationId: "demo-station-yaba",
        pumpNumber: "Pump 1",
        qrCode: "FF-YABA-P1",
        fuelType: "PMS",
        // 50 CKB/L in shannons (demo unit rate)
        pricePerLitre: "5000000000",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "demo-pump-yaba-2",
        stationId: "demo-station-yaba",
        pumpNumber: "Pump 2",
        qrCode: "FF-YABA-P2",
        fuelType: "AGO",
        // 60 CKB/L in shannons (demo unit rate)
        pricePerLitre: "6000000000",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    ])
    .onConflictDoNothing();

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
        id: "demo-device-station-yaba",
        deviceCode: "BLE-STN-YABA-01",
        deviceType: "station_beacon",
        stationId: "demo-station-yaba",
        isSimulated: true,
        status: "online",
        lastSeenAt: now,
        createdAt: now,
        updatedAt: now,
      },
    ])
    .onConflictDoNothing();

  console.log(
    "Demo seed complete (4 demo users, 1 multi-role driver, 1 vehicle + simulated BLE beacon, 1 demo station + 2 pumps + simulated beacon)."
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
