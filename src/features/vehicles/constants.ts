import type { VehicleType } from "@/lib/db/schema/vehicles";

export const ENUGU_POPULAR_ROUTES = [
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
  shuttle: "Shuttle",
  taxi: "Taxi",
};

export const VEHICLE_CODE_PREFIX: Record<VehicleType, string> = {
  keke: "KK",
  bus: "BS",
  shuttle: "SH",
  taxi: "TX",
};
