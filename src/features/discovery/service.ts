import { type Database, db as defaultDb } from "@/lib/db";
import {
  getNearbyActiveVehicles,
  type NearbyVehicleItem,
} from "@/features/vehicles/service";

export interface SimulatedBleDiscoveredVehicle extends NearbyVehicleItem {
  isSimulatedBle: true;
  beaconCode: string | null;
  simulatedRssiDbm: number;
  simulatedDistanceLabel: string;
}

const SIMULATED_SIGNAL_PROFILE = [
  { rssi: -52, distance: "~1.5m" },
  { rssi: -61, distance: "~3m" },
  { rssi: -69, distance: "~5m" },
  { rssi: -76, distance: "~8m" },
] as const;

/**
 * Simulates Bluetooth Low Energy (BLE) proximity scanning against registered
 * vehicle beacons in the database.
 *
 * IMPORTANT: BLE is strictly for local vehicle discovery & confirmation UX;
 * it NEVER performs offline Fiber settlement.
 */
export async function scanSimulatedNearbyVehicles(
  options?: { searchQuery?: string },
  db: Database = defaultDb
): Promise<SimulatedBleDiscoveredVehicle[]> {
  const vehicles = await getNearbyActiveVehicles(options, db);

  return vehicles.map((vehicle, idx) => {
    const profile =
      SIMULATED_SIGNAL_PROFILE[idx % SIMULATED_SIGNAL_PROFILE.length]!;
    const primaryBeacon = vehicle.devices[0] ?? null;

    return {
      ...vehicle,
      isSimulatedBle: true,
      beaconCode: primaryBeacon?.deviceCode ?? null,
      simulatedRssiDbm: profile.rssi,
      simulatedDistanceLabel: profile.distance,
    };
  });
}
