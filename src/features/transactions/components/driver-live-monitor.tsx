"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  CheckmarkCircle02Icon,
  VolumeHighIcon,
  VolumeOffIcon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DriverVirtualBeacon } from "@/features/devices/components/driver-virtual-beacon";
import type { VerifiedDriverConfirmationItem } from "../queries";

interface ConfirmationsPollResponse {
  todayFormatted: string;
  totalFormatted: string;
  totalTripsCount: number;
  verifiedFares: VerifiedDriverConfirmationItem[];
  newConfirmations: VerifiedDriverConfirmationItem[];
  serverTimeMs: number;
}

function playTone(
  ctx: AudioContext,
  frequency: number,
  startOffsetSec: number,
  durationSec: number
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(frequency, ctx.currentTime + startOffsetSec);

  gain.gain.setValueAtTime(0.001, ctx.currentTime + startOffsetSec);
  gain.gain.exponentialRampToValueAtTime(
    0.22,
    ctx.currentTime + startOffsetSec + 0.02
  );
  gain.gain.exponentialRampToValueAtTime(
    0.001,
    ctx.currentTime + startOffsetSec + durationSec
  );

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startOffsetSec);
  osc.stop(ctx.currentTime + startOffsetSec + durationSec + 0.02);
}

export function DriverLiveMonitor({
  initialTodayFormatted,
  initialTotalFormatted,
  initialTripsCount,
  initialVerifiedFares,
  primaryVehicleSummary,
}: {
  initialTodayFormatted: string;
  initialTotalFormatted: string;
  initialTripsCount: number;
  initialVerifiedFares: VerifiedDriverConfirmationItem[];
  primaryVehicleSummary: string;
}) {
  const [todayFormatted, setTodayFormatted] = React.useState(
    initialTodayFormatted
  );
  const [totalFormatted, setTotalFormatted] = React.useState(
    initialTotalFormatted
  );
  const [tripsCount, setTripsCount] = React.useState(initialTripsCount);
  const [fares, setFares] = React.useState<VerifiedDriverConfirmationItem[]>(
    initialVerifiedFares
  );
  const [spotlight, setSpotlight] =
    React.useState<VerifiedDriverConfirmationItem | null>(null);
  const [soundEnabled, setSoundEnabled] = React.useState(false);

  const audioCtxRef = React.useRef<AudioContext | null>(null);
  const seenIdsRef = React.useRef<Set<string>>(
    new Set(initialVerifiedFares.map((f) => f.id))
  );
  const lastSinceRef = React.useRef<number>(
    initialVerifiedFares[0]?.verifiedAtMs ?? 0
  );

  const playConfirmationChime = React.useCallback(() => {
    if (!soundEnabled || !audioCtxRef.current) return;
    const ctx = audioCtxRef.current;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    playTone(ctx, 523.25, 0, 0.14); // C5
    playTone(ctx, 783.99, 0.13, 0.24); // G5
  }, [soundEnabled]);

  async function toggleSoundAlerts() {
    if (soundEnabled) {
      setSoundEnabled(false);
      return;
    }

    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtor();
      }
      if (audioCtxRef.current.state === "suspended") {
        await audioCtxRef.current.resume();
      }
      playTone(audioCtxRef.current, 659.25, 0, 0.12);
      setSoundEnabled(true);
      toast.success("Sound alerts enabled", {
        description: "You'll hear a chime whenever a verified fare arrives.",
      });
    } catch {
      toast.error("Unable to enable audio alerts in this browser");
    }
  }

  React.useEffect(() => {
    if (lastSinceRef.current === 0) {
      lastSinceRef.current = Date.now();
    }
    let cancelled = false;

    async function pollConfirmations() {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(
          `/api/driver/confirmations?since=${lastSinceRef.current}`,
          { cache: "no-store" }
        );
        if (!res.ok || cancelled) return;

        const data = (await res.json()) as ConfirmationsPollResponse;
        if (cancelled) return;

        setTodayFormatted(data.todayFormatted);
        setTotalFormatted(data.totalFormatted);
        setTripsCount(data.totalTripsCount);
        setFares(data.verifiedFares);

        const fresh = data.verifiedFares.filter(
          (item) => !seenIdsRef.current.has(item.id)
        );
        if (fresh.length > 0) {
          for (const item of fresh) {
            seenIdsRef.current.add(item.id);
          }
          const newest = fresh[0];
          setSpotlight(newest);
          playConfirmationChime();
          toast.success(
            `Fare Confirmed: +${newest.amountFormatted}`,
            {
              description: `Paid by ${newest.payerName}${
                newest.vehicleDisplayCode
                  ? ` · ${newest.vehicleDisplayCode}`
                  : ""
              }`,
            }
          );
        }

        if (data.serverTimeMs) {
          lastSinceRef.current = data.serverTimeMs;
        }
      } catch {
        // Silently retry on next polling cycle
      }
    }

    const timer = window.setInterval(() => {
      void pollConfirmations();
    }, 2500);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [playConfirmationChime]);

  return (
    <div className="space-y-4">
      <Card className="border-secondary/10 bg-secondary text-secondary-foreground shadow-sm">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2">
            <CardDescription className="text-slate-300">
              Today&apos;s Verified Earnings
            </CardDescription>
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={toggleSoundAlerts}
              className="gap-1.5 border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white"
            >
              <HugeiconsIcon
                icon={soundEnabled ? VolumeHighIcon : VolumeOffIcon}
                strokeWidth={2}
                className="size-3"
              />
              <span>
                {soundEnabled ? "Sound Alerts: On" : "Enable Sound Chime"}
              </span>
            </Button>
          </div>
          <CardTitle className="text-3xl font-bold tracking-tight text-white">
            {todayFormatted}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
          <span>{primaryVehicleSummary}</span>
          <span>
            All-time: <strong className="text-white">{totalFormatted}</strong>{" "}
            ({tripsCount} trips)
          </span>
        </CardContent>
      </Card>

      {spotlight ? (
        <Card className="border-teal-500 bg-teal-500/10">
          <CardContent className="flex items-center justify-between gap-3 py-3.5">
            <div className="flex items-center gap-2.5">
              <HugeiconsIcon
                icon={CheckmarkCircle02Icon}
                strokeWidth={2}
                className="size-6 shrink-0 text-teal-600"
              />
              <div>
                <p className="text-xs font-semibold text-foreground">
                  Verified Fare Received!
                </p>
                <p className="text-[11px] text-muted-foreground">
                  From {spotlight.payerName}
                  {spotlight.vehicleDisplayCode
                    ? ` · ${spotlight.vehicleDisplayCode}`
                    : ""}
                </p>
              </div>
            </div>
            <span className="text-sm font-bold text-teal-700">
              +{spotlight.amountFormatted}
            </span>
          </CardContent>
        </Card>
      ) : null}

      <DriverVirtualBeacon
        latestConfirmed={fares[0] ?? null}
        activeSpotlight={spotlight}
        vehicleSummary={primaryVehicleSummary}
      />

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle>Live Payment Confirmations</CardTitle>
              <CardDescription>
                Only server-verified fares appear here—no unverified screenshots.
              </CardDescription>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-500/10 px-2.5 py-0.5 text-[11px] font-medium text-teal-700">
              <span className="size-1.5 animate-pulse rounded-full bg-teal-500" />
              Live
            </span>
          </div>
        </CardHeader>
        <CardContent>
          {fares.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Waiting for incoming passenger fares. Ask a passenger to select
              your vehicle code and complete payment.
            </p>
          ) : (
            <div className="space-y-2">
              {fares.slice(0, 8).map((tx) => (
                <Link
                  key={tx.id}
                  href={`/driver/receipt/${tx.id}`}
                  className="block"
                >
                  <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2.5 transition-colors hover:border-primary/40">
                    <div>
                      <p className="text-xs font-medium text-foreground">
                        {tx.payerName}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {tx.vehicleDisplayCode
                          ? `${tx.vehicleDisplayCode} · Verified fare`
                          : "Verified fare"}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-teal-700">
                      +{tx.amountFormatted}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
