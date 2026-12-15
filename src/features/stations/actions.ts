"use server";

import { revalidatePath } from "next/cache";
import { requireRoleContext } from "@/features/authentication/session";
import {
  assignStationCashierByEmail,
  removeStationCashier,
} from "./service";

export interface StationActionState {
  success?: boolean;
  error?: string;
}

export async function assignStationCashierAction(
  _prevState: StationActionState | null,
  formData: FormData
): Promise<StationActionState> {
  try {
    const ctx = await requireRoleContext(["station_manager"]);
    if (!ctx.activeStation) {
      return { error: "No active station found on your account." };
    }

    const email = String(formData.get("email") ?? "");
    await assignStationCashierByEmail({
      managerUserId: ctx.user.id,
      stationId: ctx.activeStation.id,
      email,
    });

    revalidatePath("/business");
    return { success: true };
  } catch (error) {
    return {
      error:
        error instanceof Error ? error.message : "Could not add cashier.",
    };
  }
}

export async function removeStationCashierAction(
  formData: FormData
): Promise<void> {
  const ctx = await requireRoleContext(["station_manager"]);
  if (!ctx.activeStation) return;

  const roleId = String(formData.get("roleId") ?? "").trim();
  if (!roleId) return;

  await removeStationCashier({
    managerUserId: ctx.user.id,
    stationId: ctx.activeStation.id,
    roleId,
  });

  revalidatePath("/business");
}
