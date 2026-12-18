"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { startAuthentication } from "@simplewebauthn/browser";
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

interface PaymentAuthDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  onAuthorized: (pin?: string) => void | Promise<void>;
}

export function PaymentAuthDialog({
  open,
  onOpenChange,
  title = "Authorize Payment",
  description = "Verify with your Passkey or 6-digit Payment PIN.",
  onAuthorized,
}: PaymentAuthDialogProps) {
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [hasPin, setHasPin] = useState(true);
  const [hasPasskey, setHasPasskey] = useState(false);
  const [tryingPasskey, setTryingPasskey] = useState(false);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const attemptPasskey = useCallback(async () => {
    setTryingPasskey(true);
    setError(null);
    try {
      const optRes = await fetch("/api/auth/passkey/verify/options", {
        method: "POST",
      });
      const options = await optRes.json();
      if (!optRes.ok) {
        setError(options.error ?? "Unable to start passkey verification.");
        return;
      }

      const authResp = await startAuthentication({ optionsJSON: options });
      const completeRes = await fetch("/api/auth/passkey/verify/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ response: authResp }),
      });
      const completeData = await completeRes.json();
      if (!completeRes.ok) {
        setError(completeData.error ?? "Passkey verification failed.");
        return;
      }

      onOpenChange(false);
      await onAuthorized();
    } catch {
      setError("Passkey cancelled or unavailable. Enter your 6-digit PIN.");
    } finally {
      setTryingPasskey(false);
    }
  }, [onAuthorized, onOpenChange]);

  useEffect(() => {
    if (!open) {
      setPin("");
      setError(null);
      return;
    }

    let cancelled = false;
    setLoadingStatus(true);
    fetch("/api/auth/security-status")
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        const pinReady = Boolean(data.hasPin);
        const passkeyReady = Boolean(data.hasPasskey);
        setHasPin(pinReady);
        setHasPasskey(passkeyReady);
        setLoadingStatus(false);

        if (passkeyReady) {
          void attemptPasskey();
        }
      })
      .catch(() => {
        if (!cancelled) setLoadingStatus(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, attemptPasskey]);

  async function handlePinSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(pin)) {
      setError("Enter your 6-digit Payment PIN.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      onOpenChange(false);
      await onAuthorized(pin);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {loadingStatus ? (
          <div className="flex items-center justify-center py-6">
            <Spinner className="size-5" />
          </div>
        ) : !hasPin && !hasPasskey ? (
          <div className="space-y-3 py-2 text-xs">
            <p className="text-muted-foreground">
              You need a 6-digit Payment PIN (or Passkey) before authorizing
              payments.
            </p>
            <Button
              render={<Link href="/passenger/account" />}
              size="sm"
              className="w-full"
            >
              Set Payment PIN in Account
            </Button>
          </div>
        ) : (
          <form onSubmit={handlePinSubmit} className="space-y-4">
            {tryingPasskey ? (
              <div className="flex items-center gap-2 rounded-lg border bg-muted/50 px-3 py-2.5 text-xs">
                <Spinner className="size-4" />
                <span>Waiting for Passkey verification...</span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="payment-auth-pin">6-Digit Payment PIN</Label>
              <Input
                id="payment-auth-pin"
                type="password"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                placeholder="••••••"
                className="h-10 text-center text-base tracking-[0.4em]"
                autoFocus={!hasPasskey}
              />
            </div>

            {error ? (
              <p className="text-xs text-destructive">{error}</p>
            ) : null}

            <DialogFooter className="flex-col gap-2 sm:flex-col">
              <Button
                type="submit"
                className="w-full"
                disabled={submitting || tryingPasskey}
              >
                {submitting ? <Spinner className="size-4" /> : "Verify & Pay"}
              </Button>
              {hasPasskey ? (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={tryingPasskey}
                  onClick={() => void attemptPasskey()}
                >
                  Use Passkey Instead
                </Button>
              ) : null}
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
