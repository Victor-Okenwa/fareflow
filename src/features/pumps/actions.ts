"use server";

import { revalidatePath } from "next/cache";
import { requireRoleContext } from "@/features/authentication/session";
import { FUEL_TYPES, type FuelType } from "@/lib/db/schema/stations";
import { FiberServiceError } from "@/lib/fiber/errors";
import { upsertStationPump } from "./service";

export interface PumpActionState {
  success?: boolean;
  error?: string;
}

export async function upsertStationPumpAction(
  _prevState: PumpActionState | null,
  formData: FormData
): Promise<PumpActionState> {
  try {
    const ctx = await requireRoleContext(["station_manager"]);
    if (!ctx.activeStation) {
      return { error: "No active station found on your account." };
    }

    const pumpId = String(formData.get("pumpId") ?? "").trim();
    const pumpNumber = String(formData.get("pumpNumber") ?? "");
    const qrCode = String(formData.get("qrCode") ?? "");
    const fuelTypeRaw = String(formData.get("fuelType") ?? "PMS").trim();
    const pricePerLitreDisplay = String(
      formData.get("pricePerLitreDisplay") ?? ""
    );

    if (!(FUEL_TYPES as readonly string[]).includes(fuelTypeRaw)) {
      return { error: "Please select a valid fuel type (PMS, AGO, or DPK)." };
    }

    await upsertStationPump({
      pumpId: pumpId || undefined,
      managerUserId: ctx.user.id,
      stationId: ctx.activeStation.id,
      pumpNumber,
      qrCode,
      fuelType: fuelTypeRaw as FuelType,
      pricePerLitreDisplay,
    });

    revalidatePath("/business");
    revalidatePath("/business/pumps");
    revalidatePath("/driver/fuel");
    return { success: true };
  } catch (error) {
    if (error instanceof FiberServiceError) {
      return { error: error.userMessage };
    }
    return {
      error:
        error instanceof Error ? error.message : "Could not save pump details.",
    };
  }
}
