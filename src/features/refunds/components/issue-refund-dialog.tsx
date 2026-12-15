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
}: {
  originalTransactionId: string;
  payerName: string;
  pumpLabel: string;
  remainingSmallest: string;
  asset: string;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [amountDisplay, setAmountDisplay] = React.useState("");
  const [reason, setReason] = React.useState<string>(REASON_PRESETS[0]);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorText, setErrorText] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setAmountDisplay("");
      setReason(REASON_PRESETS[0]);
      setErrorText(null);
    }
  }, [open]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorText(null);

    try {
      const res = await fetch("/api/business/refunds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originalTransactionId,
          amountDisplay,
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
        render={
          <Button variant="outline" size="sm" className="gap-1.5" />
        }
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

          <div className="space-y-1.5">
            <Label htmlFor="refund-amount">Refund Amount ({asset})</Label>
            <Input
              id="refund-amount"
              type="text"
              inputMode="decimal"
              value={amountDisplay}
              onChange={(e) => setAmountDisplay(e.target.value)}
              placeholder="e.g. 500"
              className="h-10 font-semibold"
              required
            />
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
            <Button type="submit" disabled={isSubmitting}>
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
