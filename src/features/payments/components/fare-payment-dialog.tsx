"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  CheckmarkCircle02Icon,
  Copy01Icon,
  QrCodeIcon,
} from "@hugeicons/core-free-icons";
import { PaymentAuthDialog } from "@/components/payment-auth-dialog";
import { Button } from "@/components/ui/button";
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
import type { NearbyVehicleItem } from "@/features/vehicles/service";
import { formatSmallestUnit } from "@/lib/fiber/hex";
import {
  formatCurrencyDisplay,
  getAssetMetadata,
  parseCurrencyInputToSmallest,
} from "@/lib/currencies";

function amountSmallestPreview(display: string, asset: string): string {
  try {
    return parseCurrencyInputToSmallest(display || "0", asset);
  } catch {
    return "0";
  }
}

interface ApiPaymentTx {
  id: string;
  status: "pending" | "processing" | "succeeded" | "failed" | "expired";
  amountFormatted: string;
  asset: string;
  fiberInvoice: string | null;
  failureReason: string | null;
  verifiedAt: string | null;
}

interface FarePaymentResponse {
  transaction?: ApiPaymentTx;
  error?: string;
  errorMessage?: string | null;
  receiptUrl?: string;
}

export function FarePaymentDialog({
  vehicle,
  open,
  onOpenChange,
}: {
  vehicle: NearbyVehicleItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [amountDisplay, setAmountDisplay] = React.useState("");
  const [idempotencyKey, setIdempotencyKey] = React.useState("");
  const [activeMode, setActiveMode] = React.useState<
    "managed" | "invoice" | null
  >(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isChecking, setIsChecking] = React.useState(false);
  const [txResult, setTxResult] = React.useState<ApiPaymentTx | null>(null);
  const [receiptUrl, setReceiptUrl] = React.useState<string | null>(null);
  const [errorText, setErrorText] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open && vehicle) {
      setAmountDisplay(formatSmallestUnit(vehicle.defaultFare, 8));
      setIdempotencyKey(crypto.randomUUID());
      setActiveMode(null);
      setTxResult(null);
      setReceiptUrl(null);
      setErrorText(null);
    }
  }, [open, vehicle]);

  const handleAmountChange = (value: string) => {
    setAmountDisplay(value);
    // New amount creates a fresh payment attempt reference
    setIdempotencyKey(crypto.randomUUID());
    setTxResult(null);
    setErrorText(null);
  };

  const verifyStatus = React.useCallback(
    async (txId: string, silent = false) => {
      setIsChecking(true);
      try {
        const res = await fetch(`/api/payments/${txId}/verify`, {
          method: "POST",
        });
        const data = (await res.json()) as FarePaymentResponse;
        if (res.ok && data.transaction) {
          setTxResult(data.transaction);
          if (data.receiptUrl) setReceiptUrl(data.receiptUrl);

          if (data.transaction.status === "succeeded") {
            toast.success("Fare paid and verified!", {
              description: `${data.transaction.amountFormatted} confirmed.`,
            });
            onOpenChange(false);
            router.push(data.receiptUrl ?? `/passenger/receipt/${txId}`);
            return;
          }

          if (!silent && data.transaction.status === "pending") {
            toast.info("Waiting for payment confirmation");
          }
        }
      } catch {
        if (!silent) {
          toast.error("Could not refresh payment status");
        }
      } finally {
        setIsChecking(false);
      }
    },
    [onOpenChange, router]
  );

  // Poll pending / processing payments while dialog stays open
  React.useEffect(() => {
    if (!open || !txResult) return;
    if (txResult.status !== "pending" && txResult.status !== "processing") {
      return;
    }

    const timer = window.setInterval(() => {
      void verifyStatus(txResult.id, true);
    }, 2500);

    return () => window.clearInterval(timer);
  }, [open, txResult, verifyStatus]);

  const [pendingAuthMode, setPendingAuthMode] = React.useState<
    "managed" | "invoice" | null
  >(null);

  async function submitFare(
    mode: "managed" | "invoice",
    pin?: string,
    skipAuthPrompt = false
  ) {
    if (!vehicle) return;
    if (!skipAuthPrompt) {
      setPendingAuthMode(mode);
      return;
    }

    // If switching from a failed managed attempt to an invoice request, use a fresh key
    const requestKey =
      mode === "invoice" && txResult?.status === "failed"
        ? crypto.randomUUID()
        : idempotencyKey;

    if (requestKey !== idempotencyKey) {
      setIdempotencyKey(requestKey);
    }

    setActiveMode(mode);
    setIsSubmitting(true);
    setErrorText(null);

    try {
      const res = await fetch("/api/payments/fares", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vehicleId: vehicle.id,
          amountDisplay,
          idempotencyKey: requestKey,
          mode,
          pin,
        }),
      });

      const data = (await res.json()) as FarePaymentResponse;
      if (!res.ok || !data.transaction) {
        const msg = data.error ?? "Unable to process fare payment.";
        setErrorText(msg);
        toast.error("Payment could not start", { description: msg });
        return;
      }

      setTxResult(data.transaction);
      if (data.receiptUrl) setReceiptUrl(data.receiptUrl);

      if (data.transaction.status === "succeeded") {
        toast.success("Fare paid and verified!", {
          description: `${data.transaction.amountFormatted} sent to ${vehicle.driver.fullName}.`,
        });
        onOpenChange(false);
        router.push(
          data.receiptUrl ?? `/passenger/receipt/${data.transaction.id}`
        );
        return;
      }

      if (data.transaction.status === "failed") {
        const reason =
          data.errorMessage ??
          data.transaction.failureReason ??
          "Payment could not be completed.";
        setErrorText(reason);
        toast.error("Payment not completed", { description: reason });
        return;
      }

      if (mode === "invoice") {
        toast.success("Payment request ready", {
          description: "Share or scan this code with your payment wallet.",
        });
      }
    } catch {
      const msg = "Network error while contacting FareFlow server.";
      setErrorText(msg);
      toast.error("Connection issue", { description: msg });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function copyInvoiceCode() {
    if (!txResult?.fiberInvoice) return;
    try {
      await navigator.clipboard.writeText(txResult.fiberInvoice);
      toast.success("Payment request code copied");
    } catch {
      toast.error("Could not copy code");
    }
  }

  if (!vehicle) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Confirm Vehicle &amp; Pay Fare</DialogTitle>
          <DialogDescription>
            Verify the vehicle code and plate number before sending your fare.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center rounded-md bg-secondary px-2.5 py-1 font-mono text-xs font-bold text-white">
                {vehicle.displayCode}
              </span>
              <span className="font-mono text-xs font-semibold text-foreground">
                {vehicle.plateNumber}
              </span>
            </div>
            <p className="mt-2 text-xs font-medium text-foreground">
              {vehicle.routeLabel ?? "City Route"}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Driver: {vehicle.driver.fullName}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fare-amount-input">
              Fare Amount ({getAssetMetadata(vehicle.asset).symbol || vehicle.asset})
            </Label>
            <Input
              id="fare-amount-input"
              type="text"
              inputMode="decimal"
              value={amountDisplay}
              onChange={(e) => handleAmountChange(e.target.value)}
              disabled={isSubmitting}
              className="h-11 text-base font-semibold"
            />
          </div>

          {errorText ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
            >
              <HugeiconsIcon
                icon={Alert02Icon}
                strokeWidth={2}
                className="mt-0.5 size-4 shrink-0"
              />
              <div className="space-y-1">
                <p className="font-medium">{errorText}</p>
                <p className="text-[11px] text-destructive/80">
                  Tip: You can generate a payment request below to pay from an
                  external wallet.
                </p>
              </div>
            </div>
          ) : null}

          {txResult?.status === "pending" && txResult.fiberInvoice ? (
            <div className="space-y-2.5 rounded-xl border bg-muted/50 p-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <HugeiconsIcon
                    icon={QrCodeIcon}
                    strokeWidth={2}
                    className="size-4 text-primary"
                  />
                  <span>Payment Request Ready</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Spinner className="size-3" />
                  <span>Waiting…</span>
                </span>
              </div>

              <div className="break-all rounded-lg border bg-background p-2 font-mono text-[10px] text-foreground">
                {txResult.fiberInvoice}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="flex-1 gap-1.5"
                  onClick={copyInvoiceCode}
                >
                  <HugeiconsIcon
                    icon={Copy01Icon}
                    strokeWidth={2}
                    className="size-3.5"
                  />
                  <span>Copy Code</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="flex-1 gap-1.5"
                  onClick={() => void verifyStatus(txResult.id, false)}
                  disabled={isChecking}
                >
                  <HugeiconsIcon
                    icon={CheckmarkCircle02Icon}
                    strokeWidth={2}
                    className="size-3.5"
                  />
                  <span>{isChecking ? "Checking…" : "Check Status"}</span>
                </Button>
              </div>
            </div>
          ) : null}

          {txResult?.status === "processing" ? (
            <div className="flex items-center gap-2 rounded-lg border bg-muted/50 px-3 py-2.5 text-xs text-foreground">
              <Spinner className="size-4 text-primary" />
              <span>Confirming payment with the network…</span>
            </div>
          ) : null}
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-col">
          <Button
            type="button"
            size="lg"
            className="h-11 w-full text-sm font-medium"
            disabled={isSubmitting}
            onClick={() => void submitFare("managed")}
          >
            {isSubmitting && activeMode === "managed" ? (
              <>
                <Spinner className="size-4" />
                <span>Paying Driver…</span>
              </>
            ) : (
              `Pay Driver Now (${formatCurrencyDisplay(
                amountSmallestPreview(amountDisplay, vehicle.asset),
                vehicle.asset
              )})`
            )}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-10 w-full text-xs font-medium"
            disabled={isSubmitting}
            onClick={() => void submitFare("invoice")}
          >
            {isSubmitting && activeMode === "invoice" ? (
              <>
                <Spinner className="size-3.5" />
                <span>Generating Request…</span>
              </>
            ) : (
              "Generate Payment Request (External Wallet)"
            )}
          </Button>

          {receiptUrl ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full text-xs"
              onClick={() => {
                onOpenChange(false);
                router.push(receiptUrl);
              }}
            >
              View Payment Receipt
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>

      <PaymentAuthDialog
        open={pendingAuthMode !== null}
        onOpenChange={(next) => {
          if (!next) setPendingAuthMode(null);
        }}
        title="Authorize Fare Payment"
        description={`Verify with your Passkey or 6-digit PIN to pay ₦${amountDisplay || "0"}.`}
        onAuthorized={async (pin) => {
          const modeToRun = pendingAuthMode ?? "managed";
          setPendingAuthMode(null);
          await submitFare(modeToRun, pin, true);
        }}
      />
    </Dialog>
  );
}
