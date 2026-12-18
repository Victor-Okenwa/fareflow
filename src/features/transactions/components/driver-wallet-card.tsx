"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  ArrowUpRight01Icon,
  Copy01Icon,
  RefreshIcon,
  Wallet01Icon,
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
import { switchActiveRoleAction } from "@/features/authentication/actions";
import type { UserWalletBalanceSummary } from "@/features/transactions/queries";
import { formatCurrencyDisplay } from "@/lib/currencies";
import { parseDisplayUnitToSmallest } from "@/lib/fiber/hex";

export function DriverWalletCard({
  balance,
  hasPassengerRole,
}: {
  balance: UserWalletBalanceSummary;
  hasPassengerRole: boolean;
}) {
  const router = useRouter();
  const [withdrawOpen, setWithdrawOpen] = React.useState(false);
  const [isRefreshing, setIsRefreshing] = React.useState(false);

  function handleRefreshBalance() {
    setIsRefreshing(true);
    router.refresh();
    window.setTimeout(() => setIsRefreshing(false), 600);
  }
  const [withdrawMode, setWithdrawMode] = React.useState<
    "passenger" | "external"
  >(hasPassengerRole ? "passenger" : "external");
  const [amountInput, setAmountInput] = React.useState("");
  const [invoice, setInvoice] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorText, setErrorText] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (withdrawOpen) {
      setWithdrawMode(hasPassengerRole ? "passenger" : "external");
      setAmountInput("");
      setInvoice("");
      setErrorText(null);
    }
  }, [hasPassengerRole, withdrawOpen]);

  const hexState = React.useMemo(() => {
    const trimmed = amountInput.trim();
    if (!trimmed) return { hex: null, error: null };
    try {
      const smallest = parseDisplayUnitToSmallest(trimmed, 8);
      if (BigInt(smallest) > BigInt(balance.availableShannons)) {
        return {
          hex: null,
          error: `Amount exceeds your available balance (${balance.availableFormatted} ${balance.asset}).`,
        };
      }
      return { hex: `0x${BigInt(smallest).toString(16)}`, error: null };
    } catch (err) {
      return {
        hex: null,
        error: err instanceof Error ? err.message : "Enter a valid amount.",
      };
    }
  }, [amountInput, balance.asset, balance.availableFormatted, balance.availableShannons]);

  const [withdrawAuthOpen, setWithdrawAuthOpen] = React.useState(false);

  async function handleExternalWithdraw(e: React.FormEvent) {
    e.preventDefault();
    setWithdrawAuthOpen(true);
  }

  async function executeAuthorizedWithdraw(pin?: string) {
    setIsSubmitting(true);
    setErrorText(null);

    try {
      const res = await fetch("/api/payments/wallet/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoice: invoice.trim(),
          idempotencyKey: crypto.randomUUID(),
          pin,
        }),
      });
      const data = (await res.json()) as {
        transaction?: { status: string; amountFormatted: string; asset: string };
        error?: string;
        errorMessage?: string | null;
        receiptUrl?: string;
      };

      if (!res.ok || !data.transaction) {
        const msg = data.error ?? "Unable to withdraw.";
        setErrorText(msg);
        toast.error("Withdrawal failed", { description: msg });
        return;
      }

      if (data.transaction.status === "succeeded") {
        toast.success("Withdrawal completed!", {
          description: `${data.transaction.amountFormatted} ${data.transaction.asset} sent.`,
        });
        setWithdrawOpen(false);
        router.refresh();
        return;
      }

      setErrorText(data.errorMessage ?? "Withdrawal could not be completed.");
    } catch {
      setErrorText("Network error while contacting FareFlow server.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <section className="rounded-2xl bg-secondary p-4 text-secondary-foreground shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <HugeiconsIcon
              icon={Wallet01Icon}
              strokeWidth={2}
              className="size-4 text-teal-400"
            />
            <span>Available Driver Balance</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleRefreshBalance}
              aria-label="Refresh balance"
              title="Refresh balance"
              className="inline-flex size-8 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20"
            >
              <HugeiconsIcon
                icon={RefreshIcon}
                strokeWidth={2}
                className={`size-3.5 ${isRefreshing ? "animate-spin" : ""}`}
              />
            </button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setWithdrawOpen(true)}
              className="h-8 gap-1.5 border-white/20 bg-white/10 text-xs font-medium text-white hover:bg-white/20 hover:text-white"
            >
              <HugeiconsIcon
                icon={ArrowUpRight01Icon}
                strokeWidth={2.2}
                className="size-3.5"
              />
              <span>Withdraw</span>
            </Button>
          </div>
        </div>

        <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-white">
          {formatCurrencyDisplay(balance.availableShannons, balance.asset)}
        </p>
      </section>

      <Dialog open={withdrawOpen} onOpenChange={setWithdrawOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Withdraw Driver Earnings</DialogTitle>
            <DialogDescription>
              Move funds to your Passenger wallet or withdraw to an external
              wallet.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-2">
            {hasPassengerRole ? (
              <button
                type="button"
                onClick={() => setWithdrawMode("passenger")}
                className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                  withdrawMode === "passenger"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                To Passenger Account
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setWithdrawMode("external")}
              className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                withdrawMode === "external"
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              } ${!hasPassengerRole ? "col-span-2" : ""}`}
            >
              Withdraw Out (External)
            </button>
          </div>

          {withdrawMode === "passenger" && hasPassengerRole ? (
            <form action={switchActiveRoleAction} className="space-y-4">
              <input type="hidden" name="role" value="passenger" />
              <div className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
                Your verified balance (
                <span className="font-mono font-semibold text-foreground">
                  {formatCurrencyDisplay(balance.availableShannons, balance.asset)}
                </span>
                ) is shared across your FareFlow account. Switching to Passenger
                mode lets you spend it immediately on fares.
              </div>
              <DialogFooter showCloseButton>
                <Button type="submit">Open Passenger Wallet</Button>
              </DialogFooter>
            </form>
          ) : (
            <form onSubmit={handleExternalWithdraw} className="space-y-3.5">
              <div className="space-y-1.5 rounded-lg border bg-muted/30 p-3">
                <Label htmlFor="driver-wd-hex">
                  Amount Hex Generator ({balance.asset})
                </Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="driver-wd-hex"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="e.g. 100"
                    className="h-9 font-mono text-xs"
                  />
                  {hexState.hex ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-9 shrink-0 gap-1 font-mono text-xs"
                      onClick={async () => {
                        await navigator.clipboard.writeText(hexState.hex!);
                        toast.success("Amount hex copied");
                      }}
                    >
                      <HugeiconsIcon
                        icon={Copy01Icon}
                        strokeWidth={2}
                        className="size-3.5"
                      />
                      <span>{hexState.hex}</span>
                    </Button>
                  ) : null}
                </div>
                {hexState.error ? (
                  <p className="text-[11px] text-destructive">
                    {hexState.error}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="driver-wd-invoice">
                  External Payment Request Code
                </Label>
                <textarea
                  id="driver-wd-invoice"
                  rows={3}
                  value={invoice}
                  onChange={(e) => setInvoice(e.target.value)}
                  placeholder="Paste payment request code (e.g. fibt1...)"
                  className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs"
                  required
                />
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
                <Button type="submit" disabled={isSubmitting || !invoice.trim()}>
                  {isSubmitting ? (
                    <>
                      <Spinner className="size-3.5" />
                      <span>Sending…</span>
                    </>
                  ) : (
                    "Confirm Withdrawal"
                  )}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <PaymentAuthDialog
        open={withdrawAuthOpen}
        onOpenChange={setWithdrawAuthOpen}
        title="Authorize Withdrawal"
        description="Verify with your Passkey or 6-digit PIN to withdraw earnings."
        onAuthorized={executeAuthorizedWithdraw}
      />
    </>
  );
}
