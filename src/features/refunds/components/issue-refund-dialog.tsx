"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  ArrowReloadHorizontalIcon,
} from "@hugeicons/core-free-icons";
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
import { formatCurrencyDisplay } from "@/lib/currencies";
import { formatSmallestUnit } from "@/lib/fiber/hex";
import { cn } from "@/lib/utils";

const REASON_PRESETS = [
  "Pump dispensed less fuel than paid",
  "Customer overpayment adjustment",
  "Incorrect amount charged",
] as const;

export function IssueRefundDialog({
  originalTransactionId,
  payerName,
  pumpLabel,
  remainingSmallest,
  asset,
  pricePerLitreSmallest,
}: {
  originalTransactionId: string;
  payerName: string;
  pumpLabel: string;
  remainingSmallest: string;
  asset: string;
  pricePerLitreSmallest?: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [refundMode, setRefundMode] = React.useState<"money" | "litres">(
    "money"
  );
  const [inputValue, setInputValue] = React.useState("");
  const [reason, setReason] = React.useState<string>(REASON_PRESETS[0]);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorText, setErrorText] = React.useState<string | null>(null);

  const unitPriceNum = React.useMemo(() => {
    if (!pricePerLitreSmallest) return null;
    const n = Number(formatSmallestUnit(pricePerLitreSmallest, 8));
    return n > 0 && !Number.isNaN(n) ? n : null;
  }, [pricePerLitreSmallest]);

  React.useEffect(() => {
    if (open) {
      setRefundMode("money");
      setInputValue("");
      setReason(REASON_PRESETS[0]);
      setErrorText(null);
    }
  }, [open]);

  const { computedAmountDisplay, conversionHint } = React.useMemo(() => {
    const cleaned = inputValue.replace(/,/g, "").trim();
    const num = Number(cleaned);
    if (!cleaned || Number.isNaN(num) || num <= 0) {
      return { computedAmountDisplay: "", conversionHint: null };
    }

    if (refundMode === "money") {
      const litres = unitPriceNum ? (num / unitPriceNum).toFixed(2) : null;
      return {
        computedAmountDisplay: cleaned,
        conversionHint: litres ? `Equivalent: ~${litres} Litres` : null,
      };
    }

    if (!unitPriceNum) {
      return {
        computedAmountDisplay: "",
        conversionHint: "Unit price unavailable for this pump.",
      };
    }

    const money = (num * unitPriceNum).toFixed(2);
    return {
      computedAmountDisplay: money,
      conversionHint: `Refund amount: ₦${Number(money).toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })} (at ₦${unitPriceNum.toLocaleString()}/L)`,
    };
  }, [inputValue, refundMode, unitPriceNum]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!computedAmountDisplay) {
      setErrorText("Enter a valid refund amount.");
      return;
    }

    setIsSubmitting(true);
    setErrorText(null);

    try {
      const res = await fetch("/api/business/refunds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originalTransactionId,
          amountDisplay: computedAmountDisplay,
          reason,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const data = (await res.json()) as {
        refund?: { status: string; amountFormatted: string; asset: string };
        error?: string;
        errorMessage?: string | null;
      };

      if (!res.ok || !data.refund) {
        const msg = data.error ?? "Unable to issue refund.";
        setErrorText(msg);
        toast.error("Refund rejected", { description: msg });
        return;
      }

      if (data.refund.status === "succeeded") {
        toast.success("Refund sent & verified!", {
          description: `${data.refund.amountFormatted} ${data.refund.asset} returned to ${payerName}.`,
        });
        setOpen(false);
        router.refresh();
        return;
      }

      const reasonMsg =
        data.errorMessage ?? "Refund could not be completed on payment network.";
      setErrorText(reasonMsg);
      toast.error("Refund not completed", { description: reasonMsg });
    } catch {
      setErrorText("Network error while issuing refund.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={<Button variant="outline" size="sm" className="gap-1.5" />}
      >
        <HugeiconsIcon
          icon={ArrowReloadHorizontalIcon}
          strokeWidth={2}
          className="size-3.5"
        />
        <span>Refund</span>
      </DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>Issue Partial or Full Refund</DialogTitle>
          <DialogDescription>
            Returning funds to {payerName} ({pumpLabel}) as a separate verified
            return payment.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2 text-xs">
            <span className="text-muted-foreground">Remaining refundable</span>
            <span className="font-mono font-semibold text-foreground">
              {formatCurrencyDisplay(remainingSmallest, asset)}
            </span>
          </div>

          {unitPriceNum ? (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setRefundMode("money");
                  setInputValue("");
                }}
                className={cn(
                  "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                  refundMode === "money"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                )}
              >
                By Money ({asset})
              </button>
              <button
                type="button"
                onClick={() => {
                  setRefundMode("litres");
                  setInputValue("");
                }}
                className={cn(
                  "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                  refundMode === "litres"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                )}
              >
                By Litres (L)
              </button>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="refund-amount">
              {refundMode === "money"
                ? `Refund Amount (${asset})`
                : "Refund Volume (Litres)"}
            </Label>
            <Input
              id="refund-amount"
              type="text"
              inputMode="decimal"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={refundMode === "money" ? "e.g. 500" : "e.g. 2.5"}
              className="h-10 font-semibold"
              required
            />
            {conversionHint ? (
              <p className="text-[11px] font-medium text-muted-foreground">
                {conversionHint}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="refund-reason">Reason</Label>
            <Input
              id="refund-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="h-9"
              required
            />
            <div className="flex flex-wrap gap-1 pt-0.5">
              {REASON_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setReason(preset)}
                  className="rounded-full border bg-muted/50 px-2 py-0.5 text-[10px] text-muted-foreground hover:text-foreground"
                >
                  {preset}
                </button>
              ))}
            </div>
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

          <DialogFooter showCloseButton>
            <Button type="submit" disabled={isSubmitting || !computedAmountDisplay}>
              {isSubmitting ? (
                <>
                  <Spinner className="size-3.5" />
                  <span>Sending Refund…</span>
                </>
              ) : (
                "Send Return Payment"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
