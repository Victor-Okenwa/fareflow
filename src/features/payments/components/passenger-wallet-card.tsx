"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  ArrowDownLeft01Icon,
  ArrowUpRight01Icon,
  CheckmarkCircle02Icon,
  Copy01Icon,
  QrCodeIcon,
  RefreshIcon,
  ViewIcon,
  ViewOffSlashIcon,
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
import type { UserWalletBalanceSummary } from "@/features/transactions/queries";
import { parseDisplayUnitToSmallest } from "@/lib/fiber/hex";
import { cn } from "@/lib/utils";
import {
  formatCurrencyDisplay,
  getAssetMetadata,
  parseCurrencyInputToSmallest,
} from "@/lib/currencies";

const QUICK_TOPUP_AMOUNTS = ["500", "1000", "2000", "5000"] as const;

interface ApiWalletTx {
  id: string;
  status: "pending" | "processing" | "succeeded" | "failed" | "expired";
  amountFormatted: string;
  asset: string;
  fiberInvoice: string | null;
  failureReason: string | null;
  verifiedAt: string | null;
}

interface WithdrawalPreview {
  amountFormatted: string;
  asset: string;
  availableFormatted: string;
  sufficientBalance: boolean;
}

interface WalletApiResponse {
  transaction?: ApiWalletTx;
  preview?: WithdrawalPreview;
  error?: string;
  errorMessage?: string | null;
  receiptUrl?: string;
}

export function PassengerWalletCard({
  balance,
}: {
  balance: UserWalletBalanceSummary;
}) {
  const router = useRouter();
  const [hideBalance, setHideBalance] = React.useState(false);
  const [isRefreshing, setIsRefreshing] = React.useState(false);

  function handleRefreshBalance() {
    setIsRefreshing(true);
    router.refresh();
    window.setTimeout(() => setIsRefreshing(false), 600);
  }

  // Top Up state
  const [topUpOpen, setTopUpOpen] = React.useState(false);
  const [topUpAmount, setTopUpAmount] = React.useState("1000");
  const [topUpKey, setTopUpKey] = React.useState("");
  const [topUpSubmitting, setTopUpSubmitting] = React.useState(false);
  const [topUpChecking, setTopUpChecking] = React.useState(false);
  const [topUpTx, setTopUpTx] = React.useState<ApiWalletTx | null>(null);
  const [topUpError, setTopUpError] = React.useState<string | null>(null);

  // Withdraw state
  const [withdrawOpen, setWithdrawOpen] = React.useState(false);
  const [withdrawAmountInput, setWithdrawAmountInput] = React.useState("");
  const [withdrawInvoice, setWithdrawInvoice] = React.useState("");
  const [withdrawKey, setWithdrawKey] = React.useState("");
  const [withdrawPreview, setWithdrawPreview] =
    React.useState<WithdrawalPreview | null>(null);
  const [withdrawPreviewLoading, setWithdrawPreviewLoading] =
    React.useState(false);
  const [withdrawSubmitting, setWithdrawSubmitting] = React.useState(false);
  const [withdrawError, setWithdrawError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (topUpOpen) {
      setTopUpAmount("1000");
      setTopUpKey(crypto.randomUUID());
      setTopUpTx(null);
      setTopUpError(null);
    }
  }, [topUpOpen]);

  React.useEffect(() => {
    if (withdrawOpen) {
      setWithdrawAmountInput("");
      setWithdrawInvoice("");
      setWithdrawKey(crypto.randomUUID());
      setWithdrawPreview(null);
      setWithdrawError(null);
    }
  }, [withdrawOpen]);

  const withdrawAmountHexState = React.useMemo(() => {
    const trimmed = withdrawAmountInput.trim();
    if (!trimmed) {
      return { hex: null, error: null };
    }
    try {
      const smallest = parseDisplayUnitToSmallest(trimmed, 8);
      if (BigInt(smallest) > BigInt(balance.availableShannons)) {
        return {
          hex: null,
          error: `Amount exceeds your available balance (${balance.availableFormatted} ${balance.asset}).`,
        };
      }
      return {
        hex: `0x${BigInt(smallest).toString(16)}`,
        error: null,
      };
    } catch (err) {
      return {
        hex: null,
        error:
          err instanceof Error ? err.message : "Enter a valid withdrawal amount.",
      };
    }
  }, [balance.asset, balance.availableFormatted, balance.availableShannons, withdrawAmountInput]);

  const checkTopUpStatus = React.useCallback(
    async (txId: string, silent = false) => {
      setTopUpChecking(true);
      try {
        const res = await fetch(`/api/payments/${txId}/verify`, {
          method: "POST",
        });
        const data = (await res.json()) as WalletApiResponse;
        if (res.ok && data.transaction) {
          setTopUpTx(data.transaction);
          if (data.transaction.status === "succeeded") {
            toast.success("Wallet topped up!", {
              description: `+${data.transaction.amountFormatted} added to your balance.`,
            });
            setTopUpOpen(false);
            router.refresh();
            return;
          }
          if (!silent && data.transaction.status === "pending") {
            toast.info("Waiting for payment confirmation");
          }
        }
      } catch {
        if (!silent) {
          toast.error("Could not refresh top-up status");
        }
      } finally {
        setTopUpChecking(false);
      }
    },
    [router]
  );

  React.useEffect(() => {
    if (!topUpOpen || !topUpTx) return;
    if (topUpTx.status !== "pending" && topUpTx.status !== "processing") return;

    const timer = window.setInterval(() => {
      void checkTopUpStatus(topUpTx.id, true);
    }, 2500);

    return () => window.clearInterval(timer);
  }, [checkTopUpStatus, topUpOpen, topUpTx]);

  async function handleGenerateTopUp(e: React.FormEvent) {
    e.preventDefault();
    setTopUpSubmitting(true);
    setTopUpError(null);

    try {
      const res = await fetch("/api/payments/wallet/topup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountDisplay: topUpAmount,
          idempotencyKey: topUpKey,
        }),
      });
      const data = (await res.json()) as WalletApiResponse;
      if (!res.ok || !data.transaction) {
        const msg = data.error ?? "Unable to create top-up request.";
        setTopUpError(msg);
        toast.error("Top-up request failed", { description: msg });
        return;
      }

      setTopUpTx(data.transaction);
      if (data.transaction.status === "succeeded") {
        toast.success("Wallet topped up!", {
          description: `+${data.transaction.amountFormatted} confirmed.`,
        });
        setTopUpOpen(false);
        router.refresh();
      } else {
        toast.success("Top-up request ready", {
          description: "Pay this request from your external wallet.",
        });
      }
    } catch {
      const msg = "Network error while contacting FareFlow server.";
      setTopUpError(msg);
      toast.error("Connection issue", { description: msg });
    } finally {
      setTopUpSubmitting(false);
    }
  }

  async function copyTopUpInvoice() {
    if (!topUpTx?.fiberInvoice) return;
    try {
      await navigator.clipboard.writeText(topUpTx.fiberInvoice);
      toast.success("Top-up request code copied");
    } catch {
      toast.error("Could not copy code");
    }
  }

  async function handlePreviewWithdrawal() {
    const trimmed = withdrawInvoice.trim();
    if (!trimmed) {
      setWithdrawError("Paste a payment request code from your external wallet.");
      return;
    }

    setWithdrawPreviewLoading(true);
    setWithdrawError(null);

    try {
      const res = await fetch("/api/payments/wallet/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoice: trimmed,
          previewOnly: true,
        }),
      });
      const data = (await res.json()) as WalletApiResponse;
      if (!res.ok || !data.preview) {
        setWithdrawPreview(null);
        setWithdrawError(
          data.error ?? "Could not read that payment request code."
        );
        return;
      }

      setWithdrawPreview(data.preview);
      if (!data.preview.sufficientBalance) {
        setWithdrawError(
          `Insufficient wallet balance (${data.preview.availableFormatted} available, ${data.preview.amountFormatted} requested).`
        );
      }
    } catch {
      setWithdrawError("Network error while checking payment request.");
    } finally {
      setWithdrawPreviewLoading(false);
    }
  }

  const [withdrawAuthOpen, setWithdrawAuthOpen] = React.useState(false);

  async function handleExecuteWithdrawal(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = withdrawInvoice.trim();
    if (!trimmed) {
      setWithdrawError("Paste a payment request code from your external wallet.");
      return;
    }
    setWithdrawAuthOpen(true);
  }

  async function executeAuthorizedWithdrawal(pin?: string) {
    const trimmed = withdrawInvoice.trim();
    if (!trimmed) return;

    setWithdrawSubmitting(true);
    setWithdrawError(null);

    try {
      const res = await fetch("/api/payments/wallet/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoice: trimmed,
          idempotencyKey: withdrawKey,
          pin,
        }),
      });
      const data = (await res.json()) as WalletApiResponse;

      if (!res.ok || !data.transaction) {
        const msg = data.error ?? "Unable to complete withdrawal.";
        setWithdrawError(msg);
        toast.error("Withdrawal could not start", { description: msg });
        return;
      }

      if (data.transaction.status === "succeeded") {
        toast.success("Withdrawal completed!", {
          description: `${data.transaction.amountFormatted} sent to your external wallet.`,
        });
        setWithdrawOpen(false);
        router.refresh();
        if (data.receiptUrl) {
          router.push(data.receiptUrl);
        }
        return;
      }

      const reason =
        data.errorMessage ??
        data.transaction.failureReason ??
        "Withdrawal could not be completed.";
      setWithdrawError(reason);
      // Fresh key so the user can retry with another request if routing failed
      setWithdrawKey(crypto.randomUUID());
      toast.error("Withdrawal not completed", { description: reason });
    } catch {
      const msg = "Network error while contacting FareFlow server.";
      setWithdrawError(msg);
      toast.error("Connection issue", { description: msg });
    } finally {
      setWithdrawSubmitting(false);
    }
  }

  return (
    <>
      <section
        aria-label="Wallet balance"
        className="relative overflow-hidden rounded-2xl bg-secondary p-4 text-secondary-foreground shadow-sm"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <HugeiconsIcon
              icon={Wallet01Icon}
              strokeWidth={2}
              className="size-4 text-teal-400"
            />
            <span>Available Balance</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleRefreshBalance}
              aria-label="Refresh balance"
              title="Refresh balance"
              className="inline-flex size-7 items-center justify-center rounded-full bg-white/10 text-slate-200 transition-colors hover:bg-white/20"
            >
              <HugeiconsIcon
                icon={RefreshIcon}
                strokeWidth={2}
                className={cn("size-3.5", isRefreshing && "animate-spin")}
              />
            </button>
            <button
              type="button"
              onClick={() => setHideBalance((prev) => !prev)}
              aria-label={hideBalance ? "Show balance" : "Hide balance"}
              className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:bg-white/20"
            >
              <HugeiconsIcon
                icon={hideBalance ? ViewIcon : ViewOffSlashIcon}
                strokeWidth={2}
                className="size-3.5"
              />
              <span>{hideBalance ? "Show" : "Hide"}</span>
            </button>
          </div>
        </div>

        <div className="mt-2 flex items-baseline gap-1.5">
          <p className="font-mono text-2xl font-bold tracking-tight text-white">
            {hideBalance
              ? "••••••"
              : formatCurrencyDisplay(balance.availableShannons, balance.asset)}
          </p>
          <span className="text-xs font-semibold text-teal-400">
            {balance.asset}
          </span>
        </div>

        <p className="mt-1 text-[11px] text-slate-300">
          {hideBalance ? (
            "Verified FareFlow balance"
          ) : (
            <>
              In: +{formatCurrencyDisplay(balance.totalCreditsShannons, balance.asset)} · Out: -
              {formatCurrencyDisplay(balance.totalDebitsShannons, balance.asset)}
              {balance.pendingTopUpCount > 0
                ? ` · ${balance.pendingTopUpCount} pending top-up`
                : ""}
            </>
          )}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <Button
            type="button"
            size="sm"
            onClick={() => setTopUpOpen(true)}
            className="h-9 gap-1.5 bg-primary font-medium text-primary-foreground hover:bg-primary/90"
          >
            <HugeiconsIcon
              icon={ArrowDownLeft01Icon}
              strokeWidth={2.2}
              className="size-3.5"
            />
            <span>Top Up</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setWithdrawOpen(true)}
            className="h-9 gap-1.5 border-white/20 bg-white/10 font-medium text-white hover:bg-white/20 hover:text-white"
          >
            <HugeiconsIcon
              icon={ArrowUpRight01Icon}
              strokeWidth={2.2}
              className="size-3.5"
            />
            <span>Withdraw</span>
          </Button>
        </div>
      </section>

      {/* Top Up Dialog */}
      <Dialog open={topUpOpen} onOpenChange={setTopUpOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Top Up Wallet</DialogTitle>
            <DialogDescription>
              Generate a payment request and complete it from your external
              wallet. Your balance updates as soon as payment is verified.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleGenerateTopUp} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="wallet-topup-amount">
                Top-Up Amount ({getAssetMetadata(balance.asset).symbol || balance.asset})
              </Label>
              <Input
                id="wallet-topup-amount"
                type="text"
                inputMode="decimal"
                value={topUpAmount}
                onChange={(e) => {
                  setTopUpAmount(e.target.value);
                  setTopUpKey(crypto.randomUUID());
                  setTopUpTx(null);
                  setTopUpError(null);
                }}
                disabled={topUpSubmitting}
                placeholder="1000"
                className="h-10 font-semibold"
                required
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {QUICK_TOPUP_AMOUNTS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setTopUpAmount(preset);
                      setTopUpKey(crypto.randomUUID());
                      setTopUpTx(null);
                      setTopUpError(null);
                    }}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
                      topUpAmount === preset
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-muted/50 text-muted-foreground hover:text-foreground"
                    )}
                  >
                    +{formatCurrencyDisplay(
                      parseCurrencyInputToSmallest(preset, balance.asset),
                      balance.asset
                    )}
                  </button>
                ))}
              </div>
            </div>

            {topUpError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                <HugeiconsIcon
                  icon={Alert02Icon}
                  strokeWidth={2}
                  className="mt-0.5 size-4 shrink-0"
                />
                <span>{topUpError}</span>
              </div>
            ) : null}

            {topUpTx?.fiberInvoice ? (
              <div className="space-y-2.5 rounded-xl border bg-muted/50 p-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <HugeiconsIcon
                      icon={QrCodeIcon}
                      strokeWidth={2}
                      className="size-4 text-primary"
                    />
                    <span>
                      Pay {topUpTx.amountFormatted}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                    <Spinner className="size-3" />
                    <span>Waiting for payment…</span>
                  </span>
                </div>

                <div className="break-all rounded-lg border bg-background p-2 font-mono text-[10px] text-foreground">
                  {topUpTx.fiberInvoice}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1 gap-1.5"
                    onClick={copyTopUpInvoice}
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
                    disabled={topUpChecking}
                    onClick={() => void checkTopUpStatus(topUpTx.id, false)}
                  >
                    <HugeiconsIcon
                      icon={CheckmarkCircle02Icon}
                      strokeWidth={2}
                      className="size-3.5"
                    />
                    <span>{topUpChecking ? "Checking…" : "Check Status"}</span>
                  </Button>
                </div>
              </div>
            ) : null}

            <DialogFooter showCloseButton>
              <Button type="submit" disabled={topUpSubmitting}>
                {topUpSubmitting ? (
                  <>
                    <Spinner className="size-3.5" />
                    <span>Generating…</span>
                  </>
                ) : topUpTx ? (
                  "Refresh Request"
                ) : (
                  `Generate Top-Up Request (${getAssetMetadata(balance.asset).symbol}${topUpAmount || "0"})`
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Withdraw Dialog */}
      <Dialog open={withdrawOpen} onOpenChange={setWithdrawOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Withdraw Funds</DialogTitle>
            <DialogDescription>
              Create a payment request in your external wallet and paste the
              request code below to withdraw from your FareFlow balance.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleExecuteWithdrawal} className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2 text-xs">
              <span className="text-muted-foreground">Available to withdraw</span>
              <span className="font-mono font-semibold text-foreground">
                {formatCurrencyDisplay(balance.availableShannons, balance.asset)}
              </span>
            </div>

            <div className="space-y-1.5 rounded-lg border bg-muted/30 p-3">
              <Label htmlFor="wallet-withdraw-amount-hex">
                Amount Hex Generator ({balance.asset})
              </Label>
              <div className="flex items-center gap-2">
                <Input
                  id="wallet-withdraw-amount-hex"
                  type="text"
                  inputMode="decimal"
                  value={withdrawAmountInput}
                  onChange={(e) => setWithdrawAmountInput(e.target.value)}
                  disabled={withdrawSubmitting}
                  placeholder="e.g. 100"
                  className="h-9 font-mono text-xs"
                />
                {withdrawAmountHexState.hex ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-9 shrink-0 gap-1.5 font-mono text-xs"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(
                          withdrawAmountHexState.hex!
                        );
                        toast.success("Amount hex copied");
                      } catch {
                        toast.error("Could not copy hex");
                      }
                    }}
                  >
                    <HugeiconsIcon
                      icon={Copy01Icon}
                      strokeWidth={2}
                      className="size-3.5"
                    />
                    <span>{withdrawAmountHexState.hex}</span>
                  </Button>
                ) : null}
              </div>
              {withdrawAmountHexState.error ? (
                <p className="text-[11px] font-medium text-destructive">
                  {withdrawAmountHexState.error}
                </p>
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  Optional: enter an amount to generate its hex value for your
                  external wallet request.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wallet-withdraw-invoice">
                External Payment Request Code
              </Label>
              <textarea
                id="wallet-withdraw-invoice"
                rows={3}
                value={withdrawInvoice}
                onChange={(e) => {
                  setWithdrawInvoice(e.target.value);
                  setWithdrawKey(crypto.randomUUID());
                  setWithdrawPreview(null);
                  setWithdrawError(null);
                }}
                disabled={withdrawSubmitting}
                placeholder="Paste payment request code (e.g. fibt1...)"
                className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none"
                required
              />
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={
                    withdrawPreviewLoading ||
                    withdrawSubmitting ||
                    !withdrawInvoice.trim()
                  }
                  onClick={() => void handlePreviewWithdrawal()}
                >
                  {withdrawPreviewLoading ? (
                    <>
                      <Spinner className="size-3" />
                      <span>Checking…</span>
                    </>
                  ) : (
                    "Check Amount"
                  )}
                </Button>
              </div>
            </div>

            {withdrawPreview ? (
              <div className="rounded-xl border border-primary/25 bg-primary/5 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">
                    Requested Withdrawal
                  </span>
                  <span className="font-mono font-bold text-foreground">
                    {withdrawPreview.amountFormatted}
                  </span>
                </div>
              </div>
            ) : null}

            {withdrawError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                <HugeiconsIcon
                  icon={Alert02Icon}
                  strokeWidth={2}
                  className="mt-0.5 size-4 shrink-0"
                />
                <span>{withdrawError}</span>
              </div>
            ) : null}

            <DialogFooter showCloseButton>
              <Button
                type="submit"
                disabled={
                  withdrawSubmitting ||
                  !withdrawInvoice.trim() ||
                  (withdrawPreview !== null &&
                    !withdrawPreview.sufficientBalance)
                }
              >
                {withdrawSubmitting ? (
                  <>
                    <Spinner className="size-3.5" />
                    <span>Sending Withdrawal…</span>
                  </>
                ) : withdrawPreview ? (
                  `Withdraw ${withdrawPreview.amountFormatted}`
                ) : (
                  "Confirm Withdrawal"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <PaymentAuthDialog
        open={withdrawAuthOpen}
        onOpenChange={setWithdrawAuthOpen}
        title="Authorize Withdrawal"
        description="Verify with your Passkey or 6-digit PIN to withdraw funds."
        onAuthorized={executeAuthorizedWithdrawal}
      />
    </>
  );
}
