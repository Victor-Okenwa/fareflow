"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { GoogleOAuthButton } from "@/components/shared/google-oauth-button";
import { StationCityCombobox } from "@/components/station-city-combobox";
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
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { signUpWithEmailAction } from "@/features/authentication/actions";
import { cn } from "@/lib/utils";

type RoleChoice = "passenger" | "driver" | "station_manager";

const ROLE_OPTIONS: Array<{
  value: RoleChoice;
  title: string;
  subtitle: string;
}> = [
  {
    value: "passenger",
    title: "Passenger",
    subtitle: "Discover vehicles and pay fares fast",
  },
  {
    value: "driver",
    title: "Commercial Driver",
    subtitle: "Receive verified fares & pay for fuel",
  },
  {
    value: "station_manager",
    title: "Filling Station",
    subtitle: "Accept pump payments & manage refunds",
  },
];

export function RegisterForm() {
  const [selectedRole, setSelectedRole] =
    React.useState<RoleChoice>("passenger");
  const [state, formAction, isPending] = React.useActionState(
    signUpWithEmailAction,
    null
  );

  React.useEffect(() => {
    if (state?.error) {
      toast.error("Registration failed", { description: state.error });
    }
    if (state?.successMessage) {
      toast.success("Account created", { description: state.successMessage });
    }
  }, [state]);

  return (
    <Card className="w-full border-border/80 shadow-sm">
      <CardHeader className="space-y-1">
        <CardTitle className="text-lg font-semibold">
          Create your FareFlow account
        </CardTitle>
        <CardDescription>
          Choose how you&apos;ll start. You can add more roles anytime.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <GoogleOAuthButton label="Sign up with Google" />

        <div className="relative flex items-center gap-3">
          <Separator className="flex-1" />
          <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            or register with email
          </span>
          <Separator className="flex-1" />
        </div>

        <form action={formAction} className="space-y-4">
          <input type="hidden" name="role" value={selectedRole} />

          <div className="space-y-2">
            <Label>I am joining as</Label>
            <div className="grid grid-cols-1 gap-2">
              {ROLE_OPTIONS.map((option) => {
                const isActive = selectedRole === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setSelectedRole(option.value)}
                    className={cn(
                      "flex flex-col items-start rounded-xl border px-3.5 py-2.5 text-left transition-colors",
                      isActive
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "border-border bg-card hover:bg-muted/60"
                    )}
                  >
                    <span className="text-xs font-semibold text-foreground">
                      {option.title}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {option.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-name">Full Name</Label>
            <Input
              id="reg-name"
              name="fullName"
              type="text"
              autoComplete="name"
              placeholder="e.g. Tunde Adeyemi"
              className="h-10"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-email">Email</Label>
            <Input
              id="reg-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              className="h-10"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-phone">Phone Number (optional)</Label>
            <Input
              id="reg-phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              placeholder="+2348012345678"
              className="h-10"
            />
          </div>

          {selectedRole === "station_manager" ? (
            <div className="space-y-3 rounded-xl border bg-muted/40 p-3">
              <div className="space-y-1.5">
                <Label htmlFor="reg-station-name">Filling Station Name</Label>
                <Input
                  id="reg-station-name"
                  name="stationName"
                  type="text"
                  placeholder="e.g. New Haven Mobility Energy"
                  className="h-10 bg-background"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reg-station-city">City / Area</Label>
                <StationCityCombobox
                  id="reg-station-city"
                  name="stationCity"
                  placeholder="Select city / area..."
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reg-station-address">
                  Address <span className="text-muted-foreground">(optional)</span>
                </Label>
                <Input
                  id="reg-station-address"
                  name="stationAddress"
                  type="text"
                  placeholder="e.g. 14 Chime Avenue, New Haven"
                  className="h-10 bg-background"
                />
              </div>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="reg-password">Password</Label>
            <Input
              id="reg-password"
              name="password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              minLength={8}
              className="h-10"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-payment-pin">6-Digit Payment PIN</Label>
            <Input
              id="reg-payment-pin"
              name="paymentPin"
              type="password"
              inputMode="numeric"
              pattern="\d{6}"
              maxLength={6}
              placeholder="••••••"
              className="h-10 tracking-widest"
              required
            />
            <p className="text-[11px] text-muted-foreground">
              Required to authorize payments. You can also add a biometric
              Passkey in Account settings after signing up.
            </p>
          </div>

          {state?.error ? (
            <div
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {state.error}
            </div>
          ) : null}

          {state?.successMessage ? (
            <div
              role="status"
              className="rounded-lg border border-teal-500/30 bg-teal-500/10 px-3 py-2 text-xs text-teal-800"
            >
              {state.successMessage}
            </div>
          ) : null}

          <Button
            type="submit"
            size="lg"
            className="h-11 w-full text-sm font-medium"
            disabled={isPending}
          >
            {isPending ? (
              <>
                <Spinner className="size-4" />
                <span>Creating account…</span>
              </>
            ) : (
              "Create Account"
            )}
          </Button>
        </form>

        <p className="text-center text-xs text-muted-foreground">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-primary hover:underline"
          >
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
