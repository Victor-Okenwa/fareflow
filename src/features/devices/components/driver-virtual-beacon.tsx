"use client";

import * as React from "react";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Copy01Icon, SmartPhone01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { buildWokwiSerialCommand } from "@/features/devices/beacon-payload";
import type { VerifiedDriverConfirmationItem } from "@/features/transactions/queries";
import { cn } from "@/lib/utils";

interface SerialPortLike {
  open: (opts: { baudRate: number }) => Promise<void>;
  writable: WritableStream<Uint8Array> | null;
}

export function DriverVirtualBeacon({
  latestConfirmed,
  activeSpotlight,
  vehicleSummary,
}: {
  latestConfirmed: VerifiedDriverConfirmationItem | null;
  activeSpotlight: VerifiedDriverConfirmationItem | null;
  vehicleSummary: string;
}) {
  const [oledShowingConfirm, setOledShowingConfirm] = React.useState(false);
  const [serialPort, setSerialPort] = React.useState<SerialPortLike | null>(
    null
  );

  React.useEffect(() => {
    if (!activeSpotlight) return;
    setOledShowingConfirm(true);
    const timer = window.setTimeout(() => {
      setOledShowingConfirm(false);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [activeSpotlight]);

  const targetTx = activeSpotlight ?? latestConfirmed;
  const serialCommand = React.useMemo(() => {
    if (!targetTx) return null;
    return buildWokwiSerialCommand({
      id: targetTx.id,
      status: "succeeded",
      verifiedAt: targetTx.verifiedAtMs,
      amount: targetTx.amount,
      asset: targetTx.asset,
      vehicleDisplayCode: targetTx.vehicleDisplayCode,
    });
  }, [targetTx]);

  async function copySerialCommand() {
    if (!serialCommand) return;
    try {
      await navigator.clipboard.writeText(serialCommand);
      toast.success("Wokwi Serial command copied", {
        description: "Paste into Wokwi Serial Monitor and press Enter.",
      });
    } catch {
      toast.error("Could not copy command");
    }
  }

  async function sendViaWebSerial() {
    if (!serialCommand) return;
    const nav = navigator as unknown as {
      serial?: { requestPort: () => Promise<SerialPortLike> };
    };
    if (!nav.serial) {
      toast.info("Web Serial unavailable", {
        description:
          "Use Copy Serial Command and paste into Wokwi Serial Monitor.",
      });
      return;
    }

    try {
      let port = serialPort;
      if (!port) {
        port = await nav.serial.requestPort();
        await port.open({ baudRate: 115200 });
        setSerialPort(port);
      }
      if (port.writable) {
        const writer = port.writable.getWriter();
        await writer.write(new TextEncoder().encode(`${serialCommand}\n`));
        writer.releaseLock();
        toast.success("Sent to connected ESP32 Serial port");
      }
    } catch {
      toast.error("Could not write to serial port");
    }
  }

  const displayTx = oledShowingConfirm ? targetTx : null;
  const displayParts = serialCommand?.split("|") ?? [];

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-1.5 text-sm">
              <HugeiconsIcon
                icon={SmartPhone01Icon}
                strokeWidth={2}
                className="size-4 text-primary"
              />
              <span>Virtual ESP32 Beacon (Wokwi Mirror)</span>
            </CardTitle>
            <CardDescription className="text-[11px]">
              Mirrors the `FAREFLOW-SIM.cpp` OLED &amp; buzzer state; emits
              serial payloads only after Fiber verification.
            </CardDescription>
          </div>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-medium",
              oledShowingConfirm
                ? "bg-teal-500/15 text-teal-700"
                : "bg-muted text-muted-foreground"
            )}
          >
            <span
              className={cn(
                "size-1.5 rounded-full",
                oledShowingConfirm
                  ? "animate-ping bg-teal-500"
                  : "bg-primary/60"
              )}
            />
            {oledShowingConfirm ? "LED ON (8s)" : "Standby"}
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Simulated 128x64 SSD1306 Monochrome OLED Screen */}
        <div className="rounded-xl border-2 border-slate-700 bg-slate-950 p-3 font-mono text-sky-100 shadow-inner">
          {displayTx && displayParts.length >= 4 ? (
            <div className="space-y-1.5">
              <div className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                FARE VERIFIED
              </div>
              <p className="text-lg font-bold tracking-tight text-white">
                {displayParts[2]}
              </p>
              <p className="text-[11px] text-sky-200">
                Vehicle: {displayParts[1]}
              </p>
              <p className="text-[10px] text-sky-300/80">
                Ref: {displayParts[3]}
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="flex items-center justify-between border-b border-sky-200/20 pb-1 text-[10px] text-sky-300">
                <span>FareFlow Beacon</span>
                <span>115200</span>
              </div>
              <p className="pt-1 text-base font-bold text-white">READY</p>
              <p className="text-[11px] text-sky-200/80">
                {vehicleSummary} · Waiting for verified NGN fare…
              </p>
            </div>
          )}
        </div>

        {serialCommand ? (
          <div className="space-y-2">
            <div className="break-all rounded-lg border bg-muted/40 px-2.5 py-1.5 font-mono text-[10px] text-foreground">
              {serialCommand}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1 gap-1.5"
                onClick={copySerialCommand}
              >
                <HugeiconsIcon
                  icon={Copy01Icon}
                  strokeWidth={2}
                  className="size-3.5"
                />
                <span>Copy Wokwi Serial</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="flex-1"
                onClick={sendViaWebSerial}
              >
                Send via Web Serial
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-muted-foreground">
            Receive a verified fare to generate a `CONFIRM|...` serial command
            for Wokwi.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
