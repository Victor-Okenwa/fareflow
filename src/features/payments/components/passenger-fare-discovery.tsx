"use client";

import * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  ArrowRight01Icon,
  Car01Icon,
  RefreshIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { PassengerTransitMap } from "@/features/discovery/components/passenger-transit-map";
import type { MapStationItem } from "@/features/discovery/components/passenger-transit-map-client";
import type { SimulatedBleDiscoveredVehicle } from "@/features/discovery/service";
import { formatCurrencyDisplay } from "@/lib/currencies";
import { cn } from "@/lib/utils";
import { FarePaymentDialog } from "./fare-payment-dialog";

export function PassengerFareDiscovery({
  vehicles,
  stations,
  currentUserId,
}: {
  vehicles: SimulatedBleDiscoveredVehicle[];
  stations: MapStationItem[];
  currentUserId: string;
}) {
  const [viewMode, setViewMode] = React.useState<"list" | "map">("list");
  const [query, setQuery] = React.useState("");
  const [isScanning, setIsScanning] = React.useState(false);
  const [scanTick, setScanTick] = React.useState(0);
  const [selectedVehicle, setSelectedVehicle] =
    React.useState<SimulatedBleDiscoveredVehicle | null>(null);
  const [dialogOpen, setDialogOpen] = React.useState(false);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return vehicles;
    return vehicles.filter(
      (v) =>
        v.displayCode.toLowerCase().includes(q) ||
        v.plateNumber.toLowerCase().includes(q) ||
        (v.routeLabel?.toLowerCase().includes(q) ?? false) ||
        (v.beaconCode?.toLowerCase().includes(q) ?? false) ||
        v.driver.fullName.toLowerCase().includes(q)
    );
  }, [query, vehicles]);

  function triggerSimulatedScan() {
    setIsScanning(true);
    window.setTimeout(() => {
      setScanTick((t) => t + 1);
      setIsScanning(false);
    }, 500);
  }

  function openPaymentFor(vehicle: SimulatedBleDiscoveredVehicle) {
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
        <div className="flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-500/30 bg-teal-500/10 px-2.5 py-0.5 text-[10px] font-medium text-teal-700">
            <span className="size-1.5 rounded-full bg-teal-500" />
            Simulated BLE{scanTick > 0 ? ` · ${filtered.length} found` : ""}
          </span>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={triggerSimulatedScan}
            disabled={isScanning}
            className="gap-1"
          >
            {isScanning ? (
              <Spinner className="size-3" />
            ) : (
              <HugeiconsIcon
                icon={RefreshIcon}
                strokeWidth={2}
                className="size-3"
              />
            )}
            <span>{isScanning ? "Scanning…" : "Scan"}</span>
          </Button>
          <div className="inline-flex rounded-md border bg-muted/50 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={cn(
                "rounded px-2 py-0.5 font-medium transition-colors",
                viewMode === "list"
                  ? "bg-background text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              List
            </button>
            <button
              type="button"
              data-tour="passenger-scan-map"
              onClick={() => setViewMode("map")}
              className={cn(
                "rounded px-2 py-0.5 font-medium transition-colors",
                viewMode === "map"
                  ? "bg-background text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Map
            </button>
          </div>
        </div>
      </div>

      {filtered.length >= 2 ? (
        <div className="flex items-start gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-[11px] text-foreground">
          <HugeiconsIcon
            icon={Alert02Icon}
            strokeWidth={2}
            className="mt-0.5 size-3.5 shrink-0 text-primary"
          />
          <span>
            Multiple beacons detected nearby. Always confirm both the{" "}
            <strong>Short Code</strong> and <strong>Plate Number</strong> on the
            vehicle before paying.
          </span>
        </div>
      ) : null}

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

      {viewMode === "map" ? (
        <PassengerTransitMap
          vehicles={filtered}
          stations={stations}
          currentUserId={currentUserId}
          onSelectVehicle={openPaymentFor}
        />
      ) : filtered.length === 0 ? (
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
            const firstName = vehicle.driver.fullName.split(" ")[0];

            return (
              <Card
                key={vehicle.id}
                className="transition-colors hover:border-primary/40"
              >
                <CardContent className="flex items-center justify-between gap-3 py-3.5">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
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
                      {vehicle.beaconCode ? (
                        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                          {vehicle.beaconCode} ({vehicle.simulatedDistanceLabel})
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
