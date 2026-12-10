import type { VehicleType } from "@/lib/db/schema/vehicles";

// Initial launch-market route presets (Enugu first, expandable to additional cities)
export const POPULAR_ROUTES = [
  "Ogbete Main Market → New Haven",
  "Holy Ghost Park → Independence Layout",
  "Abakpa Nike → Old Park",
  "Garriki Awkunanaw → Mayor Market",
  "Trans-Ekulu → Ogui Junction",
  "Agbani Road → Coal Camp",
  "UNEC Gate → Kenyatta Market",
  "Emene → Old Park",
] as const;

export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
  keke: "Keke (Tricycle)",
  bus: "Bus",
  taxi: "Taxi",
  okada: "Okada (Motorcycle)",
};

export const VEHICLE_CODE_PREFIX: Record<VehicleType, string> = {
  keke: "KK",
  bus: "BS",
  taxi: "TX",
  okada: "OK",
};

/**
 * Validates that a plate number includes at least one dash (`-`) with
 * alphanumeric characters both before and after the first dash, and returns
 * a normalized uppercase plate number.
 */
export function validateAndNormalizePlateNumber(raw: string): string {
  const compact = raw.trim().toUpperCase().replace(/\s+/g, "");

  if (!compact) {
    throw new Error("Please enter a valid plate number (e.g. ENU-482-AA).");
  }

  if (!compact.includes("-")) {
    throw new Error(
      "Plate number must include at least one dash (e.g. ENU-482-AA)."
    );
  }

  if (!/^[A-Z0-9-]+$/.test(compact)) {
    throw new Error(
      "Plate number can only contain letters, numbers, and dashes."
    );
  }

  const firstDashIndex = compact.indexOf("-");
  const beforeFirstDash = compact.slice(0, firstDashIndex);
  const afterFirstDashClean = compact
    .slice(firstDashIndex + 1)
    .replace(/-/g, "");

  if (!beforeFirstDash || !afterFirstDashClean) {
    throw new Error(
      "Plate number must include characters before and after the dash (e.g. ENU-482-AA)."
    );
  }

  // Collapse repeated dashes and trim any leading/trailing dashes while keeping internal dashes
  return compact.replace(/-+/g, "-").replace(/^-|-$/g, "");
}

/**
 * Auto-generates the vehicle short code from `vehicleType` and `plateNumber`:
 * - Maps vehicle type to prefix (`KK`, `BS`, `TX`, `OK`)
 * - Ignores all characters before (and including) the first dash (`-`)
 * - Concatenates the remaining characters with all dashes removed
 */
export function generateVehicleDisplayCode(
  vehicleType: VehicleType,
  rawPlateNumber: string
): string {
  const normalizedPlate = validateAndNormalizePlateNumber(rawPlateNumber);
  const firstDashIndex = normalizedPlate.indexOf("-");
  const suffix = normalizedPlate.slice(firstDashIndex + 1).replace(/-/g, "");
  const prefix = VEHICLE_CODE_PREFIX[vehicleType];

  return `${prefix}-${suffix}`;
}

/**
 * Non-throwing helper for live UI preview while typing a plate number.
 */
export function previewVehicleDisplayCode(
  vehicleType: VehicleType,
  rawPlateNumber: string
): string | null {
  try {
    return generateVehicleDisplayCode(vehicleType, rawPlateNumber);
  } catch {
    return null;
  }
}
