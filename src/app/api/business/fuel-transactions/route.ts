import { getApiRoleContext } from "@/features/authentication/session";
import { advanceFuelTransactionLifecycle } from "@/features/pumps/service";
import type { FuelLifecycleStatus } from "@/lib/db/schema";

interface UpdateFuelLifecycleBody {
  fuelTransactionId?: string;
  nextStatus?: FuelLifecycleStatus;
  dispensedAmountDisplay?: string;
  litresDispensed?: string;
  notes?: string;
}

export async function POST(request: Request) {
  const auth = await getApiRoleContext(["station_cashier", "station_manager"]);
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  if (!auth.ctx.activeStation) {
    return Response.json(
      { error: "No station assigned to your account." },
      { status: 404 }
    );
  }

  let body: UpdateFuelLifecycleBody;
  try {
    body = (await request.json()) as UpdateFuelLifecycleBody;
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (!body.fuelTransactionId || !body.nextStatus) {
    return Response.json(
      { error: "Fuel transaction ID and next status are required." },
      { status: 400 }
    );
  }

  try {
    const updated = await advanceFuelTransactionLifecycle({
      fuelTransactionId: body.fuelTransactionId,
      stationId: auth.ctx.activeStation.id,
      actorUserId: auth.ctx.user.id,
      nextStatus: body.nextStatus,
      dispensedAmountDisplay: body.dispensedAmountDisplay,
      litresDispensed: body.litresDispensed,
      notes: body.notes,
    });

    return Response.json({ fuelTransaction: updated });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not update fuel transaction.",
      },
      { status: 400 }
    );
  }
}
