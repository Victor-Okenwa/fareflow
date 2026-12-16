"use client";

import "leaflet/dist/leaflet.css";
import * as React from "react";
import L from "leaflet";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  ENUGU_CENTER,
  resolveStationMapPosition,
  resolveVehicleMapPosition,
} from "@/features/discovery/map-coordinates";
import type { SimulatedBleDiscoveredVehicle } from "@/features/discovery/service";
import { formatCurrencyDisplay } from "@/lib/currencies";

export interface MapStationItem {
  id: string;
  name: string;
  address: string;
  city: string;
  pumps: Array<{
    id: string;
    pumpNumber: string;
    qrCode: string;
    fuelType: string;
  }>;
  devices: Array<{
    id: string;
    deviceCode: string;
    isSimulated: boolean;
  }>;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function PassengerTransitMapClient({
  vehicles,
  stations,
  currentUserId,
  onSelectVehicle,
}: {
  vehicles: SimulatedBleDiscoveredVehicle[];
  stations: MapStationItem[];
  currentUserId: string;
  onSelectVehicle: (vehicle: SimulatedBleDiscoveredVehicle) => void;
}) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const mapRef = React.useRef<L.Map | null>(null);
  const layerGroupRef = React.useRef<L.LayerGroup | null>(null);
  const userLayerRef = React.useRef<L.LayerGroup | null>(null);
  const onSelectRef = React.useRef(onSelectVehicle);

  React.useEffect(() => {
    onSelectRef.current = onSelectVehicle;
  }, [onSelectVehicle]);

  React.useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [ENUGU_CENTER.lat, ENUGU_CENTER.lng],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const markersLayer = L.layerGroup().addTo(map);
    const userLayer = L.layerGroup().addTo(map);

    mapRef.current = map;
    layerGroupRef.current = markersLayer;
    userLayerRef.current = userLayer;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      userLayerRef.current = null;
    };
  }, []);

  React.useEffect(() => {
    const map = mapRef.current;
    const layer = layerGroupRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const bounds: L.LatLngTuple[] = [];

    for (const vehicle of vehicles) {
      const pos = resolveVehicleMapPosition(vehicle);
      bounds.push([pos.lat, pos.lng]);

      const isOwn = vehicle.driverUserId === currentUserId;
      const fareFormatted = formatCurrencyDisplay(
        vehicle.defaultFare,
        vehicle.asset
      );

      const icon = L.divIcon({
        className: "",
        iconSize: [86, 28],
        iconAnchor: [43, 14],
        html: `<div style="display:inline-flex;align-items:center;gap:4px;background:#0f172a;color:#ffffff;border:2px solid #2563eb;border-radius:9999px;padding:3px 8px;font-family:monospace;font-size:11px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,0.28);white-space:nowrap;">
          <span style="width:6px;height:6px;border-radius:9999px;background:#14b8a6;display:inline-block;"></span>
          <span>${escapeHtml(vehicle.displayCode)}</span>
        </div>`,
      });

      const marker = L.marker([pos.lat, pos.lng], { icon });

      const popupEl = document.createElement("div");
      popupEl.style.minWidth = "190px";
      popupEl.style.fontFamily = "system-ui, sans-serif";
      popupEl.innerHTML = `
        <div style="font-size:12px;line-height:1.4;">
          <div style="font-weight:700;color:#0f172a;">${escapeHtml(vehicle.displayCode)} · ${escapeHtml(vehicle.plateNumber)}</div>
          <div style="color:#475569;margin-top:2px;">${escapeHtml(vehicle.routeLabel ?? pos.areaLabel)}</div>
          <div style="color:#64748b;font-size:11px;margin-top:2px;">Driver: ${escapeHtml(vehicle.driver.fullName)} · ${escapeHtml(fareFormatted)}</div>
          ${vehicle.beaconCode ? `<div style="font-family:monospace;font-size:10px;color:#0f766e;margin-top:2px;">BLE: ${escapeHtml(vehicle.beaconCode)}</div>` : ""}
        </div>
      `;

      if (!isOwn) {
        const payBtn = document.createElement("button");
        payBtn.type = "button";
        payBtn.textContent = `Pay Fare (${fareFormatted})`;
        payBtn.style.cssText =
          "margin-top:8px;width:100%;background:#2563eb;color:#fff;border:none;border-radius:6px;padding:6px 10px;font-size:11px;font-weight:600;cursor:pointer;";
        payBtn.onclick = () => {
          map.closePopup();
          onSelectRef.current(vehicle);
        };
        popupEl.appendChild(payBtn);
      } else {
        const ownBadge = document.createElement("div");
        ownBadge.textContent = "Your registered vehicle";
        ownBadge.style.cssText =
          "margin-top:6px;font-size:10px;color:#64748b;font-style:italic;";
        popupEl.appendChild(ownBadge);
      }

      marker.bindPopup(popupEl);
      marker.addTo(layer);
    }

    for (const station of stations) {
      const pos = resolveStationMapPosition(station);
      bounds.push([pos.lat, pos.lng]);

      const beacon = station.devices[0]?.deviceCode;
      const pumpCodes = station.pumps.map((p) => p.qrCode).join(", ");

      const icon = L.divIcon({
        className: "",
        iconSize: [78, 28],
        iconAnchor: [39, 14],
        html: `<div style="display:inline-flex;align-items:center;gap:4px;background:#0f766e;color:#ffffff;border:2px solid #ffffff;border-radius:9999px;padding:3px 8px;font-family:system-ui,sans-serif;font-size:11px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,0.28);white-space:nowrap;">
          <span>⛽</span>
          <span>Station</span>
        </div>`,
      });

      const marker = L.marker([pos.lat, pos.lng], { icon });
      marker.bindPopup(`
        <div style="min-width:190px;font-family:system-ui,sans-serif;font-size:12px;line-height:1.4;">
          <div style="font-weight:700;color:#0f172a;">${escapeHtml(station.name)}</div>
          <div style="color:#475569;margin-top:2px;">${escapeHtml(station.address)}</div>
          ${pumpCodes ? `<div style="font-family:monospace;font-size:10px;color:#334155;margin-top:4px;">Pumps: ${escapeHtml(pumpCodes)}</div>` : ""}
          ${beacon ? `<div style="font-family:monospace;font-size:10px;color:#0f766e;margin-top:2px;">BLE: ${escapeHtml(beacon)}</div>` : ""}
        </div>
      `);
      marker.addTo(layer);
    }

    if (bounds.length > 0) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    }
  }, [currentUserId, stations, vehicles]);

  function handleLocateMe() {
    if (!navigator.geolocation) {
      toast.error("Location is not supported in this browser.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const map = mapRef.current;
        const userLayer = userLayerRef.current;
        if (!map || !userLayer) return;

        userLayer.clearLayers();
        L.circleMarker([pos.coords.latitude, pos.coords.longitude], {
          radius: 8,
          color: "#2563eb",
          fillColor: "#3b82f6",
          fillOpacity: 0.85,
          weight: 2,
        })
          .bindPopup("You are here")
          .addTo(userLayer);

        map.setView([pos.coords.latitude, pos.coords.longitude], 14);
      },
      () => {
        toast.info("Could not get GPS location", {
          description: "Showing simulated Enugu beacon locations.",
        });
      }
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="relative overflow-hidden rounded-xl border bg-muted/30">
        <div ref={containerRef} className="h-[340px] w-full z-0" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-secondary ring-2 ring-primary" />
            Driver Beacon ({vehicles.length})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-teal-600" />
            Filling Station ({stations.length})
          </span>
        </div>

        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={handleLocateMe}
        >
          My Location
        </Button>
      </div>

      <p className="text-[10px] text-muted-foreground">
        Simulated Beacon Locations on OpenStreetMap · Tap any Driver pin to pay
        fare directly.
      </p>
    </div>
  );
}
