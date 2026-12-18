"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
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

interface PasskeyOnboardingCardProps {
  nextHref: string;
}

export function PasskeyOnboardingCard({ nextHref }: PasskeyOnboardingCardProps) {
  const router = useRouter();
  const [deviceName, setDeviceName] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleAddPasskey() {
    startTransition(async () => {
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

        toast.success("Passkey added! You're ready to go.");
        router.push(nextHref);
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Passkey setup cancelled."
        );
      }
    });
  }

  return (
    <Card className="w-full max-w-md shadow-sm">
      <CardHeader className="text-center">
        <CardTitle className="text-lg">Set Up a Passkey</CardTitle>
        <CardDescription>
          Use Face ID, Touch ID, or your device lock for fast, one-tap payment
          verification instead of typing your 6-digit PIN every time.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="onboard-passkey-label">
            Device Label <span className="text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id="onboard-passkey-label"
            value={deviceName}
            onChange={(e) => setDeviceName(e.target.value)}
            placeholder="e.g. My Phone"
            className="h-10"
          />
        </div>

        <Button
          type="button"
          className="h-10 w-full"
          disabled={isPending}
          onClick={handleAddPasskey}
        >
          {isPending ? <Spinner className="size-4" /> : "Set Up Passkey"}
        </Button>

        <Button
          render={<Link href={nextHref} />}
          variant="ghost"
          className="h-9 w-full text-xs text-muted-foreground"
        >
          Skip for now
        </Button>
      </CardContent>
    </Card>
  );
}
