"use client";

import * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowRight01Icon,
  Car01Icon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { NearbyVehicleItem } from "@/features/vehicles/service";
import { formatCurrencyDisplay } from "@/lib/currencies";
import { FarePaymentDialog } from "./fare-payment-dialog";

export function PassengerFareDiscovery({
  vehicles,
  currentUserId,
}: {
  vehicles: NearbyVehicleItem[];
  currentUserId: string;
}) {
  const [query, setQuery] = React.useState("");
  const [selectedVehicle, setSelectedVehicle] =
    React.useState<NearbyVehicleItem | null>(null);
  const [dialogOpen, setDialogOpen] = React.useState(false);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return vehicles;
    return vehicles.filter(
      (v) =>
        v.displayCode.toLowerCase().includes(q) ||
        v.plateNumber.toLowerCase().includes(q) ||
        (v.routeLabel?.toLowerCase().includes(q) ?? false) ||
        v.driver.fullName.toLowerCase().includes(q)
    );
  }, [query, vehicles]);

  function openPaymentFor(vehicle: NearbyVehicleItem) {
    setSelectedVehicle(vehicle);
    setDialogOpen(true);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            Nearby Vehicles
          </h2>
          <p className="text-[11px] text-muted-foreground">
            Match the short code &amp; plate number on your Keke, bus, taxi, or
            Okada before paying.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-500/30 bg-teal-500/10 px-2.5 py-0.5 text-[10px] font-medium text-teal-700">
          <span className="size-1.5 rounded-full bg-teal-500" />
          Simulated BLE Scan
        </span>
      </div>

      <div className="relative">
        <HugeiconsIcon
          icon={Search01Icon}
          strokeWidth={2}
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search short code (KK-482KK), plate, or route"
          className="h-10 bg-background pl-9"
        />
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-xs text-muted-foreground">
            {vehicles.length === 0
              ? "No active vehicles registered yet. Drivers can register a vehicle from Driver mode."
              : "No vehicles matched your search."}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((vehicle) => {
            const isOwnVehicle = vehicle.driverUserId === currentUserId;
            const beacon = vehicle.devices[0];
            const firstName = vehicle.driver.fullName.split(" ")[0];

            return (
              <Card
                key={vehicle.id}
                className="transition-colors hover:border-primary/40"
              >
                <CardContent className="flex items-center justify-between gap-3 py-3.5">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-0.5 font-mono text-xs font-bold text-white">
                        <HugeiconsIcon
                          icon={Car01Icon}
                          strokeWidth={2}
                          className="size-3.5 text-teal-400"
                        />
                        {vehicle.displayCode}
                      </span>
                      <span className="font-mono text-xs font-semibold text-foreground">
                        {vehicle.plateNumber}
                      </span>
                      {beacon ? (
                        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                          {beacon.deviceCode}
                        </span>
                      ) : null}
                    </div>

                    <p className="truncate text-xs font-medium text-foreground">
                      {vehicle.routeLabel ?? "City Route"}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Driver: {firstName} · Standard fare{" "}
                      <span className="font-semibold text-foreground">
                        {formatCurrencyDisplay(
                          vehicle.defaultFare,
                          vehicle.asset
                        )}
                      </span>
                    </p>
                  </div>

                  {isOwnVehicle ? (
                    <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                      Your Vehicle
                    </span>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      className="shrink-0 gap-1"
                      onClick={() => openPaymentFor(vehicle)}
                    >
                      <span>Pay</span>
                      <HugeiconsIcon
                        icon={ArrowRight01Icon}
                        strokeWidth={2}
                        className="size-3.5"
                      />
                    </Button>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <FarePaymentDialog
        vehicle={selectedVehicle}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
      />
    </div>
  );
}
