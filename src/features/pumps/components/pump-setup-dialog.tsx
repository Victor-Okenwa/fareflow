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
import { upsertStationPumpAction } from "@/features/pumps/actions";
import { generatePumpCode } from "@/features/pumps/code";
import { FUEL_TYPES, type FuelType } from "@/lib/db/schema/stations";
import { formatSmallestUnit } from "@/lib/fiber/hex";
import { cn } from "@/lib/utils";

interface PumpRow {
  id: string;
  pumpNumber: string;
  qrCode: string;
  fuelType: FuelType;
  pricePerLitre: string | null;
}

export function PumpSetupDialog({
  stationName,
  existingPump,
  triggerLabel,
}: {
  stationName: string;
  existingPump?: PumpRow;
  triggerLabel?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [pumpNumber, setPumpNumber] = React.useState(
    existingPump?.pumpNumber ?? ""
  );
  const [fuelType, setFuelType] = React.useState<FuelType>(
    existingPump?.fuelType ?? "PMS"
  );
  const [state, formAction, isPending] = React.useActionState(
    upsertStationPumpAction,
    null
  );

  React.useEffect(() => {
    if (open) {
      setPumpNumber(existingPump?.pumpNumber ?? "");
      setFuelType(existingPump?.fuelType ?? "PMS");
    }
  }, [existingPump, open]);

  React.useEffect(() => {
    if (state?.error) {
      toast.error("Could not save pump", { description: state.error });
    } else if (state?.success) {
      toast.success(existingPump ? "Pump updated" : "Pump added");
      setOpen(false);
    }
  }, [existingPump, state]);

  const defaultPrice = existingPump?.pricePerLitre
    ? formatSmallestUnit(existingPump.pricePerLitre, 8)
    : "1050";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            variant={existingPump ? "outline" : "default"}
            size="sm"
            className="gap-1.5"
          />
        }
      >
        <HugeiconsIcon
          icon={existingPump ? Edit02Icon : Add01Icon}
          strokeWidth={2}
          className="size-3.5"
        />
        <span>{triggerLabel ?? (existingPump ? "Edit" : "Add Pump")}</span>
      </DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {existingPump ? `Edit ${existingPump.pumpNumber}` : "Add Fuel Pump"}
          </DialogTitle>
          <DialogDescription>
            Each pump gets a unique QR code so drivers can pay directly at the
            dispenser.
          </DialogDescription>
        </DialogHeader>

        <form action={formAction} className="space-y-3.5">
          {existingPump ? (
            <input type="hidden" name="pumpId" value={existingPump.id} />
          ) : null}
          <input type="hidden" name="fuelType" value={fuelType} />

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <Label htmlFor="pump-number">Pump Name</Label>
              <Input
                id="pump-number"
                name="pumpNumber"
                value={pumpNumber}
                onChange={(e) => setPumpNumber(e.target.value)}
                placeholder="e.g. Pump 3"
                className="h-9"
                required
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="pump-code-preview">Code (Auto)</Label>
              <div
                id="pump-code-preview"
                className="flex h-9 items-center rounded-md border border-secondary/20 bg-secondary px-3 font-mono text-xs font-bold text-secondary-foreground"
              >
                {pumpNumber.trim()
                  ? generatePumpCode(stationName, pumpNumber)
                  : "Auto"}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Fuel Type</Label>
            <div className="grid grid-cols-3 gap-1.5">
              {FUEL_TYPES.map((ft) => (
                <button
                  key={ft}
                  type="button"
                  onClick={() => setFuelType(ft)}
                  className={cn(
                    "rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors",
                    fuelType === ft
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-card text-foreground hover:bg-muted"
                  )}
                >
                  {ft}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="pump-price">Price per Litre (NGN)</Label>
            <Input
              id="pump-price"
              name="pricePerLitreDisplay"
              type="text"
              inputMode="decimal"
              defaultValue={defaultPrice}
              placeholder="1050"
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
            <Button type="submit" disabled={isPending}>
              {isPending ? (
                <>
                  <Spinner className="size-3.5" />
                  <span>Saving…</span>
                </>
              ) : existingPump ? (
                "Save Changes"
              ) : (
                "Create Pump"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
