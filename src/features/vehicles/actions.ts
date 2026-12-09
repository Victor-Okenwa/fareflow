"use server";

import { revalidatePath } from "next/cache";
import { requireRoleContext } from "@/features/authentication/session";
import { VEHICLE_TYPES, type VehicleType } from "@/lib/db/schema/vehicles";
import { FiberServiceError } from "@/lib/fiber/errors";
import { upsertDriverVehicle } from "./service";

export interface VehicleActionState {
  success?: boolean;
  error?: string;
}

export async function upsertDriverVehicleAction(
  _prevState: VehicleActionState | null,
  formData: FormData
): Promise<VehicleActionState> {
  try {
    const ctx = await requireRoleContext(["driver"]);

    const vehicleIdRaw = String(formData.get("vehicleId") ?? "").trim();
    const vehicleTypeRaw = String(formData.get("vehicleType") ?? "keke").trim();
    const plateNumber = String(formData.get("plateNumber") ?? "");
    const displayCode = String(formData.get("displayCode") ?? "");
    const routeLabel = String(formData.get("routeLabel") ?? "");
    const defaultFareDisplay = String(formData.get("defaultFareDisplay") ?? "");

    if (!(VEHICLE_TYPES as readonly string[]).includes(vehicleTypeRaw)) {
      return { error: "Please choose a valid vehicle type." };
    }

    await upsertDriverVehicle({
      vehicleId: vehicleIdRaw || undefined,
      driverUserId: ctx.user.id,
      vehicleType: vehicleTypeRaw as VehicleType,
      plateNumber,
      displayCode: displayCode || undefined,
      routeLabel,
      defaultFareDisplay,
    });

    revalidatePath("/driver");
    revalidatePath("/driver/earnings");
    revalidatePath("/passenger");

    return { success: true };
  } catch (error) {
    if (error instanceof FiberServiceError) {
      return { error: error.userMessage };
    }
    return {
      error:
        error instanceof Error
          ? error.message
          : "Could not save vehicle details.",
    };
  }
}
