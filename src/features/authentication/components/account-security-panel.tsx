"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { startRegistration } from "@simplewebauthn/browser";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import {
  deleteAccountAction,
  deletePasskeyAction,
  setPaymentPinAction,
  updatePasswordAction,
  updateProfileNameAction,
} from "@/features/authentication/actions";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface PasskeySummary {
  id: string;
  deviceName: string | null;
  createdAt: Date;
}

interface AccountSecurityPanelProps {
  fullName: string;
  hasPin: boolean;
  passkeys: PasskeySummary[];
}

export function AccountSecurityPanel({
  fullName,
  hasPin,
  passkeys,
}: AccountSecurityPanelProps) {
  const router = useRouter();
  const [nameState, nameAction, namePending] = useActionState(
    updateProfileNameAction,
    undefined
  );
  const [pwState, pwAction, pwPending] = useActionState(
    updatePasswordAction,
    undefined
  );
  const [pinState, pinAction, pinPending] = useActionState(
    setPaymentPinAction,
    undefined
  );
  const [passkeyPending, startPasskeyTransition] = useTransition();
  const [deviceName, setDeviceName] = useState("");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletePending, startDeleteTransition] = useTransition();

  function handleRegisterPasskey() {
    startPasskeyTransition(async () => {
      try {
        const optRes = await fetch("/api/auth/passkey/register/options", {
          method: "POST",
        });
        const options = await optRes.json();
        if (!optRes.ok) {
          toast.error(options.error ?? "Unable to start passkey setup.");
          return;
        }

        const attResp = await startRegistration({ optionsJSON: options });
        const verifyRes = await fetch("/api/auth/passkey/register/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            response: attResp,
            deviceName: deviceName.trim() || "Device Passkey",
          }),
        });
        const verifyData = await verifyRes.json();
        if (!verifyRes.ok) {
          toast.error(verifyData.error ?? "Passkey verification failed.");
          return;
        }

        setDeviceName("");
        toast.success("Passkey added for payment verification.");
        router.refresh();
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Passkey setup cancelled."
        );
      }
    });
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Edit Profile Name</CardTitle>
          <CardDescription>Update your display name on receipts.</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={nameAction} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="acc-full-name">Full Name</Label>
              <Input
                id="acc-full-name"
                name="fullName"
                defaultValue={fullName}
                required
                className="h-9"
              />
            </div>
            {nameState?.error ? (
              <p className="text-xs text-destructive">{nameState.error}</p>
            ) : null}
            {nameState?.successMessage ? (
              <p className="text-xs text-emerald-600">{nameState.successMessage}</p>
            ) : null}
            <Button type="submit" size="sm" disabled={namePending}>
              {namePending ? <Spinner className="size-3.5" /> : "Save Name"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Password</CardTitle>
          <CardDescription>Add or update your sign-in password.</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={pwAction} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="acc-password">New Password</Label>
              <Input
                id="acc-password"
                name="password"
                type="password"
                minLength={6}
                placeholder="At least 6 characters"
                required
                className="h-9"
              />
            </div>
            {pwState?.error ? (
              <p className="text-xs text-destructive">{pwState.error}</p>
            ) : null}
            {pwState?.successMessage ? (
              <p className="text-xs text-emerald-600">{pwState.successMessage}</p>
            ) : null}
            <Button type="submit" size="sm" disabled={pwPending}>
              {pwPending ? <Spinner className="size-3.5" /> : "Update Password"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">6-Digit Payment PIN</CardTitle>
          <CardDescription>
            {hasPin
              ? "Your 6-digit PIN is active. Enter a new one below to change it."
              : "Set a 6-digit PIN to authorize fare and wallet payments."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={pinAction} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="acc-payment-pin">6-Digit PIN</Label>
              <Input
                id="acc-payment-pin"
                name="pin"
                type="password"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                placeholder="••••••"
                required
                className="h-9 tracking-widest"
              />
            </div>
            {pinState?.error ? (
              <p className="text-xs text-destructive">{pinState.error}</p>
            ) : null}
            {pinState?.successMessage ? (
              <p className="text-xs text-emerald-600">{pinState.successMessage}</p>
            ) : null}
            <Button type="submit" size="sm" disabled={pinPending}>
              {pinPending ? <Spinner className="size-3.5" /> : "Save Payment PIN"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Passkeys (Biometric / Device)</CardTitle>
          <CardDescription>
            Use Face ID, Touch ID, or device lock to verify payments.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              placeholder="Device label (e.g. My Phone)"
              className="h-9"
            />
            <Button
              type="button"
              size="sm"
              onClick={handleRegisterPasskey}
              disabled={passkeyPending}
            >
              {passkeyPending ? <Spinner className="size-3.5" /> : "Add Passkey"}
            </Button>
          </div>

          {passkeys.length > 0 ? (
            <div className="space-y-2 pt-1">
              {passkeys.map((pk) => (
                <div
                  key={pk.id}
                  className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-medium text-foreground">
                      {pk.deviceName ?? "Device Passkey"}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Added {new Date(pk.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <form action={deletePasskeyAction.bind(null, pk.id)}>
                    <Button type="submit" variant="ghost" size="sm">
                      Remove
                    </Button>
                  </form>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              No passkeys added yet.
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="border-destructive/30">
        <CardHeader>
          <CardTitle className="text-sm text-destructive">
            Delete Account
          </CardTitle>
          <CardDescription>
            Permanently remove your FareFlow profile, passkeys, and active
            sessions.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => setDeleteDialogOpen(true)}
          >
            Delete My Account
          </Button>
        </CardContent>
      </Card>

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete your account?</DialogTitle>
            <DialogDescription>
              This will sign you out and permanently remove your profile,
              payment PIN, and passkeys. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDeleteDialogOpen(false)}
              disabled={deletePending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={deletePending}
              onClick={() =>
                startDeleteTransition(async () => {
                  await deleteAccountAction();
                })
              }
            >
              {deletePending ? (
                <Spinner className="size-3.5" />
              ) : (
                "Confirm Delete"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
