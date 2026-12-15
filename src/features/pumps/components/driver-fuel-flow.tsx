"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  CheckmarkCircle02Icon,
  Copy01Icon,
  FuelStationIcon,
  QrCodeIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { DEFAULT_ASSET, formatCurrencyDisplay } from "@/lib/currencies";
import { formatSmallestUnit } from "@/lib/fiber/hex";

interface PumpOption {
  id: string;
  pumpNumber: string;
  qrCode: string;
  fuelType: string;
  pricePerLitre: string | null;
}

interface StationOption {
  id: string;
  name: string;
  address: string;
  city: string;
  pumps: PumpOption[];
  devices: Array<{ id: string; deviceCode: string; isSimulated: boolean }>;
}

interface FuelApiTx {
  id: string;
  status: "pending" | "processing" | "succeeded" | "failed" | "expired";
  amountFormatted: string;
  asset: string;
  fiberInvoice: string | null;
  failureReason: string | null;
}

export function DriverFuelFlow({
  stations,
}: {
  stations: StationOption[];
}) {
  const router = useRouter();
  const [qrInput, setQrInput] = React.useState("");
  const [lookupLoading, setLookupLoading] = React.useState(false);

  const [selectedPump, setSelectedPump] = React.useState<{
    pump: PumpOption;
    stationName: string;
  } | null>(null);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [amountDisplay, setAmountDisplay] = React.useState("5000");
  const [idempotencyKey, setIdempotencyKey] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [txResult, setTxResult] = React.useState<FuelApiTx | null>(null);
  const [errorText, setErrorText] = React.useState<string | null>(null);

  function openPumpPayment(pump: PumpOption, stationName: string) {
    setSelectedPump({ pump, stationName });
    setAmountDisplay("5000");
    setIdempotencyKey(crypto.randomUUID());
    setTxResult(null);
    setErrorText(null);
    setDialogOpen(true);
  }

  async function handleLookupQr(e: React.FormEvent) {
    e.preventDefault();
    const code = qrInput.trim().toUpperCase();
    if (!code) {
      toast.error("Enter a pump QR code (e.g. FF-NHV-P1)");
      return;
    }

    setLookupLoading(true);
    try {
      const res = await fetch(
        `/api/driver/fuel?qr=${encodeURIComponent(code)}`
      );
      const data = (await res.json()) as {
        pump?: PumpOption & { station: { name: string } };
        error?: string;
      };
      if (!res.ok || !data.pump) {
        toast.error("Pump not found", {
          description: data.error ?? `No active pump for "${code}".`,
        });
        return;
      }

      openPumpPayment(data.pump, data.pump.station.name);
    } catch {
      toast.error("Could not look up pump code");
    } finally {
      setLookupLoading(false);
    }
  }

  async function submitFuelPayment(mode: "managed" | "invoice") {
    if (!selectedPump) return;

    const requestKey =
      mode === "invoice" && txResult?.status === "failed"
        ? crypto.randomUUID()
        : idempotencyKey;
    if (requestKey !== idempotencyKey) {
      setIdempotencyKey(requestKey);
    }

    setIsSubmitting(true);
    setErrorText(null);

    try {
      const res = await fetch("/api/driver/fuel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          qrCode: selectedPump.pump.qrCode,
          amountDisplay,
          idempotencyKey: requestKey,
          mode,
        }),
      });
      const data = (await res.json()) as {
        transaction?: FuelApiTx;
        error?: string;
        errorMessage?: string | null;
        receiptUrl?: string;
      };

      if (!res.ok || !data.transaction) {
        const msg = data.error ?? "Unable to start fuel payment.";
        setErrorText(msg);
        toast.error("Fuel payment could not start", { description: msg });
        return;
      }

      setTxResult(data.transaction);
      if (data.transaction.status === "succeeded") {
        toast.success("Fuel payment verified!", {
          description: `${formatCurrencyDisplay(
            String(Math.round(Number(data.transaction.amountFormatted) * 1e8)),
            data.transaction.asset
          )} paid to ${selectedPump.stationName}.`,
        });
        setDialogOpen(false);
        router.refresh();
        if (data.receiptUrl) {
          router.push(data.receiptUrl);
        }
        return;
      }

      if (data.transaction.status === "failed") {
        const reason =
          data.errorMessage ??
          data.transaction.failureReason ??
          "Fuel payment could not be completed.";
        setErrorText(reason);
        toast.error("Fuel payment not completed", { description: reason });
        return;
      }

      if (mode === "invoice") {
        toast.success("Fuel payment request ready");
      }
    } catch {
      setErrorText("Network error while contacting FareFlow server.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const estimatedLitres = React.useMemo(() => {
    if (!selectedPump?.pump.pricePerLitre) return null;
    const price = Number(formatSmallestUnit(selectedPump.pump.pricePerLitre, 8));
    const amt = Number(amountDisplay.replace(/,/g, ""));
    if (!price || !amt || Number.isNaN(amt) || amt <= 0) return null;
    return (amt / price).toFixed(2);
  }, [amountDisplay, selectedPump]);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <HugeiconsIcon
                icon={QrCodeIcon}
                strokeWidth={2}
                className="size-4 text-primary"
              />
              <span>Scan or Enter Pump QR Code</span>
            </CardTitle>
            <span className="inline-flex items-center gap-1 rounded-full border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-[10px] font-medium text-teal-700">
              Simulated BLE
            </span>
          </div>
          <CardDescription>
            Enter the pump code printed on the dispenser (e.g.{" "}
            <span className="font-mono font-medium text-foreground">
              FF-NHV-P1
            </span>
            ) to pay before, during, or after fueling.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLookupQr} className="flex gap-2">
            <div className="relative flex-1">
              <HugeiconsIcon
                icon={Search01Icon}
                strokeWidth={2}
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value.toUpperCase())}
                placeholder="e.g. FF-NHV-P1"
                className="h-10 pl-9 font-mono uppercase"
              />
            </div>
            <Button type="submit" className="h-10" disabled={lookupLoading}>
              {lookupLoading ? <Spinner className="size-4" /> : "Find Pump"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">
          Partner Filling Stations
        </h2>

        {stations.map((station) => (
          <Card key={station.id}>
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-1.5 text-sm">
                    <HugeiconsIcon
                      icon={FuelStationIcon}
                      strokeWidth={2}
                      className="size-4 text-primary"
                    />
                    <span>{station.name}</span>
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {station.address}, {station.city}
                  </CardDescription>
                </div>
                {station.devices[0] ? (
                  <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                    {station.devices[0].deviceCode}
                  </span>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {station.pumps.map((pump) => (
                <button
                  key={pump.id}
                  type="button"
                  onClick={() => openPumpPayment(pump, station.name)}
                  className="flex items-center justify-between rounded-lg border bg-muted/40 p-3 text-left transition-colors hover:border-primary/50 hover:bg-primary/5"
                >
                  <div>
                    <p className="text-xs font-semibold text-foreground">
                      {pump.pumpNumber} · {pump.fuelType}
                    </p>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      QR: {pump.qrCode}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-primary">
                    {pump.pricePerLitre
                      ? `${formatCurrencyDisplay(pump.pricePerLitre, DEFAULT_ASSET)}/L`
                      : "Pay"}
                  </span>
                </button>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pay for Fuel</DialogTitle>
            <DialogDescription>
              {selectedPump
                ? `${selectedPump.stationName} · ${selectedPump.pump.pumpNumber} (${selectedPump.pump.qrCode})`
                : "Confirm fuel pump and amount"}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="fuel-amount-input">
                Fuel Amount ({DEFAULT_ASSET})
              </Label>
              <Input
                id="fuel-amount-input"
                type="text"
                inputMode="decimal"
                value={amountDisplay}
                onChange={(e) => {
                  setAmountDisplay(e.target.value);
                  setIdempotencyKey(crypto.randomUUID());
                  setTxResult(null);
                  setErrorText(null);
                }}
                className="h-11 text-base font-semibold"
              />
              {estimatedLitres ? (
                <p className="text-[11px] text-muted-foreground">
                  Estimated volume: ~{estimatedLitres} Litres (
                  {selectedPump?.pump.fuelType})
                </p>
              ) : null}
            </div>

            {errorText ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                <HugeiconsIcon
                  icon={Alert02Icon}
                  strokeWidth={2}
                  className="mt-0.5 size-4 shrink-0"
                />
                <span>{errorText}</span>
              </div>
            ) : null}

            {txResult?.status === "pending" && txResult.fiberInvoice ? (
              <div className="space-y-2 rounded-xl border bg-muted/50 p-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold">
                  <HugeiconsIcon
                    icon={CheckmarkCircle02Icon}
                    strokeWidth={2}
                    className="size-4 text-primary"
                  />
                  Payment Request Ready
                </p>
                <div className="break-all rounded border bg-background p-2 font-mono text-[10px]">
                  {txResult.fiberInvoice}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full gap-1.5"
                  onClick={async () => {
                    await navigator.clipboard.writeText(txResult.fiberInvoice!);
                    toast.success("Payment request copied");
                  }}
                >
                  <HugeiconsIcon
                    icon={Copy01Icon}
                    strokeWidth={2}
                    className="size-3.5"
                  />
                  <span>Copy Code</span>
                </Button>
              </div>
            ) : null}
          </div>

          <DialogFooter className="flex-col gap-2 sm:flex-col">
            <Button
              type="button"
              size="lg"
              className="h-11 w-full"
              disabled={isSubmitting}
              onClick={() => void submitFuelPayment("managed")}
            >
              {isSubmitting ? (
                <>
                  <Spinner className="size-4" />
                  <span>Paying Station…</span>
                </>
              ) : (
                `Pay Station Now (₦${amountDisplay || "0"})`
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-10 w-full text-xs"
              disabled={isSubmitting}
              onClick={() => void submitFuelPayment("invoice")}
            >
              Generate Payment Request (External Wallet)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
