"use client";

import * as React from "react";
import { toast } from "sonner";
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
import { Spinner } from "@/components/ui/spinner";
import { completeOnboardingAction } from "@/features/authentication/actions";
import { cn } from "@/lib/utils";

type RoleChoice = "passenger" | "driver" | "station_manager";

const ONBOARDING_ROLES: Array<{
  value: RoleChoice;
  title: string;
  subtitle: string;
}> = [
  {
    value: "passenger",
    title: "Passenger",
    subtitle: "Find nearby vehicles and pay transport fares",
  },
  {
    value: "driver",
    title: "Commercial Driver",
    subtitle: "Receive instant verified fares & pay at stations",
  },
  {
    value: "station_manager",
    title: "Filling Station Manager",
    subtitle: "Manage pumps, incoming fuel payments & refunds",
  },
];

export function OnboardingForm({ fullName }: { fullName: string }) {
  const [selectedRole, setSelectedRole] =
    React.useState<RoleChoice>("passenger");
  const [state, formAction, isPending] = React.useActionState(
    completeOnboardingAction,
    null
  );

  React.useEffect(() => {
    if (state?.error) {
      toast.error("Setup failed", { description: state.error });
    }
  }, [state]);

  return (
    <Card className="w-full border-border/80 shadow-sm">
      <CardHeader className="space-y-1">
        <CardTitle className="text-lg font-semibold">
          Welcome, {fullName.split(" ")[0]}
        </CardTitle>
        <CardDescription>
          Pick your primary FareFlow experience to finish setting up your
          account.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          <input type="hidden" name="role" value={selectedRole} />

          <div className="grid grid-cols-1 gap-2.5">
            {ONBOARDING_ROLES.map((option) => {
              const isActive = selectedRole === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setSelectedRole(option.value)}
                  className={cn(
                    "flex flex-col items-start rounded-xl border px-3.5 py-3 text-left transition-colors",
                    isActive
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : "border-border bg-card hover:bg-muted/60"
                  )}
                >
                  <span className="text-sm font-semibold text-foreground">
                    {option.title}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {option.subtitle}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedRole !== "passenger" ? (
            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border bg-muted/40 px-3 py-2.5 text-xs">
              <input
                type="checkbox"
                name="alsoPassenger"
                defaultChecked
                className="size-4 accent-primary"
              />
              <span>
                Also enable <strong>Passenger</strong> mode on my account
              </span>
            </label>
          ) : null}

          {selectedRole === "station_manager" ? (
            <div className="space-y-3 rounded-xl border bg-muted/40 p-3">
              <div className="space-y-1.5">
                <Label htmlFor="onboard-station-name">
                  Filling Station Name
                </Label>
                <Input
                  id="onboard-station-name"
                  name="stationName"
                  type="text"
                  placeholder="e.g. FareFlow New Haven Station"
                  className="h-10 bg-background"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="onboard-station-city">City / Area</Label>
                <StationCityCombobox
                  id="onboard-station-city"
                  name="stationCity"
                  placeholder="Select city / area..."
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="onboard-station-address">
                  Address <span className="text-muted-foreground">(optional)</span>
                </Label>
                <Input
                  id="onboard-station-address"
                  name="stationAddress"
                  type="text"
                  placeholder="e.g. 14 Chime Avenue, New Haven"
                  className="h-10 bg-background"
                />
              </div>
            </div>
          ) : null}

          {state?.error ? (
            <div
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {state.error}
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
                <span>Setting up workspace…</span>
              </>
            ) : (
              "Continue to FareFlow"
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
