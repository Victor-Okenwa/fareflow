"use client";

import * as React from "react";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Edit02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { VEHICLE_TYPES, type VehicleType } from "@/lib/db/schema/vehicles";
import { formatSmallestUnit } from "@/lib/fiber/hex";
import { cn } from "@/lib/utils";
import { upsertDriverVehicleAction } from "../actions";
import {
  POPULAR_ROUTES,
  previewVehicleDisplayCode,
  VEHICLE_CODE_PREFIX,
  VEHICLE_TYPE_LABELS,
} from "../constants";
import type { VehicleWithDevices } from "../service";

export function VehicleSetupDialog({
  existingVehicle,
  triggerLabel,
  triggerVariant,
}: {
  existingVehicle?: VehicleWithDevices | null;
  triggerLabel?: string;
  triggerVariant?: "default" | "outline" | "secondary";
}) {
  const [open, setOpen] = React.useState(false);
  const [vehicleType, setVehicleType] = React.useState<VehicleType>(
    existingVehicle?.vehicleType ?? "keke"
  );
  const [plateNumber, setPlateNumber] = React.useState(
    existingVehicle?.plateNumber ?? ""
  );
  const [routeLabel, setRouteLabel] = React.useState(
    existingVehicle?.routeLabel ?? POPULAR_ROUTES[0]
  );

  React.useEffect(() => {
    if (open) {
      setVehicleType(existingVehicle?.vehicleType ?? "keke");
      setPlateNumber(existingVehicle?.plateNumber ?? "");
      setRouteLabel(existingVehicle?.routeLabel ?? POPULAR_ROUTES[0]);
    }
  }, [existingVehicle, open]);

  const [state, formAction, isPending] = React.useActionState(
    upsertDriverVehicleAction,
    null
  );

  React.useEffect(() => {
    if (state?.error) {
      toast.error("Vehicle save failed", { description: state.error });
    } else if (state?.success) {
      toast.success(
        existingVehicle ? "Vehicle updated" : "Vehicle registered",
        {
          description: "Nearby passengers can now discover your vehicle.",
        }
      );
      setOpen(false);
    }
  }, [existingVehicle, state]);

  const computedCode = previewVehicleDisplayCode(vehicleType, plateNumber);
  const trimmedPlate = plateNumber.trim();
  const missingDashWarning =
    trimmedPlate.length > 0 && !trimmedPlate.includes("-");

  const defaultFareValue = existingVehicle
    ? formatSmallestUnit(existingVehicle.defaultFare, 8)
    : "100";

  const label =
    triggerLabel ??
    (existingVehicle ? "Edit Vehicle" : "Register Your Vehicle");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            variant={
              triggerVariant ?? (existingVehicle ? "outline" : "default")
            }
            size="sm"
            className="gap-1.5"
          />
        }
      >
        <HugeiconsIcon
          icon={existingVehicle ? Edit02Icon : Add01Icon}
          strokeWidth={2}
          className="size-3.5"
        />
        <span>{label}</span>
      </DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {existingVehicle
              ? `Edit ${existingVehicle.displayCode}`
              : "Register Transport Vehicle"}
          </DialogTitle>
          <DialogDescription>
            Passengers use your auto-generated short code and plate number to
            confirm they are paying the right driver.
          </DialogDescription>
        </DialogHeader>

        <form action={formAction} className="space-y-3.5">
          {existingVehicle ? (
            <input type="hidden" name="vehicleId" value={existingVehicle.id} />
          ) : null}
          <input type="hidden" name="vehicleType" value={vehicleType} />

          <div className="space-y-1.5">
            <Label>Vehicle Type</Label>
            <div className="grid grid-cols-2 gap-1.5">
              {VEHICLE_TYPES.map((vt) => (
                <button
                  key={vt}
                  type="button"
                  onClick={() => setVehicleType(vt)}
                  className={cn(
                    "flex items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors",
                    vehicleType === vt
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-card text-foreground hover:bg-muted"
                  )}
                >
                  <span>{VEHICLE_TYPE_LABELS[vt]}</span>
                  <span className="font-mono text-[10px] opacity-75">
                    {VEHICLE_CODE_PREFIX[vt]}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <Label htmlFor="veh-plate">Plate Number</Label>
              <Input
                id="veh-plate"
                name="plateNumber"
                value={plateNumber}
                onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                placeholder="e.g. ENU-482-AA"
                pattern=".*-.*"
                title="Plate number must include at least one dash (e.g. ENU-482-AA)"
                aria-invalid={missingDashWarning}
                className="h-9 font-mono uppercase"
                required
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="veh-code-preview">Short Code (Auto)</Label>
              <div
                id="veh-code-preview"
                aria-live="polite"
                className={cn(
                  "flex h-9 items-center rounded-md border px-3 font-mono text-xs font-bold",
                  computedCode
                    ? "border-secondary/20 bg-secondary text-secondary-foreground"
                    : "border-dashed border-border bg-muted/50 text-muted-foreground"
                )}
              >
                {computedCode ?? `${VEHICLE_CODE_PREFIX[vehicleType]}-...`}
              </div>
            </div>
          </div>

          {missingDashWarning ? (
            <p className="text-[11px] font-medium text-destructive">
              Include at least one dash in the plate number (e.g. ENU-482-AA).
            </p>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              Short code uses your vehicle prefix + characters after the first
              dash.
            </p>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="veh-route">Route</Label>
            <Input
              id="veh-route"
              name="routeLabel"
              value={routeLabel}
              onChange={(e) => setRouteLabel(e.target.value)}
              placeholder="e.g. Ogbete Main Market → New Haven"
              className="h-9"
              required
            />
            <div className="flex flex-wrap gap-1 pt-0.5">
              {POPULAR_ROUTES.slice(0, 4).map((route) => (
                <button
                  key={route}
                  type="button"
                  onClick={() => setRouteLabel(route)}
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[10px] transition-colors",
                    routeLabel === route
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-muted/50 text-muted-foreground hover:text-foreground"
                  )}
                >
                  {route}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="veh-fare">Standard Fare (CKB)</Label>
            <Input
              id="veh-fare"
              name="defaultFareDisplay"
              type="text"
              inputMode="decimal"
              defaultValue={defaultFareValue}
              placeholder="100"
              className="h-9"
              required
            />
          </div>

          {state?.error ? (
            <div
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {state.error}
            </div>
          ) : null}

          <DialogFooter showCloseButton>
            <Button
              type="submit"
              disabled={isPending || (trimmedPlate.length > 0 && !computedCode)}
            >
              {isPending ? (
                <>
                  <Spinner className="size-3.5" />
                  <span>Saving…</span>
                </>
              ) : existingVehicle ? (
                "Save Changes"
              ) : (
                "Register Vehicle"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
