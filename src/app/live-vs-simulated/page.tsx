import Image from "next/image";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowLeft01Icon,
  CheckmarkCircle02Icon,
  InformationCircleIcon,
} from "@hugeicons/core-free-icons";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const BOUNDARY_ROWS = [
  {
    component: "Fiber NGN Payments & Refunds",
    mode: "Live / Real" as const,
    details:
      "Executed and verified via server-side JSON-RPC to dual Fiber Network v0.10.1 nodes (8227 payee / 8229 payer) settling NGN xUDT on CKB Testnet with idempotency and BigInt accounting.",
  },
  {
    component: "Database & Refund Invariants",
    mode: "Live / Real" as const,
    details:
      "SQLite / Turso via Drizzle ORM storing exact 8-decimal smallest-unit integer strings and enforcing remaining refundable balance caps on the backend.",
  },
  {
    component: "BLE Discovery & Map Coordinates",
    mode: "Simulated" as const,
    details:
      "Disclosed Simulated BLE beacons (isSimulated: true, e.g. BLE-KEKE-042, BLE-STN-NHV-01) and Enugu hub coordinates on OpenStreetMap. Never performs offline settlement.",
  },
  {
    component: "Wokwi ESP32 Vehicle Beacon",
    mode: "Simulated" as const,
    details:
      "FAREFLOW-SIM.cpp runs a READY -> 5s -> FARE VERIFIED (NGN 500.00) chime demo on free-tier Wokwi (ESP32 + 128x64 I2C OLED + Piezo Buzzer), and also accepts CONFIRM|... / FAIL|... Serial commands (115200 baud).",
  },
] as const;

export default function LiveVsSimulatedPage() {
  return (
    <div className="min-h-dvh bg-slate-50 px-4 py-8 text-foreground sm:px-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
          >
            <HugeiconsIcon
              icon={ArrowLeft01Icon}
              strokeWidth={2}
              className="size-4"
            />
            <span>Back to Home</span>
          </Link>

          <Link href="/" className="flex items-center gap-2">
            <Image
              src="/assets/brand/logo.svg"
              alt="FareFlow logo"
              width={28}
              height={22}
            />
            <span className="text-sm font-semibold text-secondary">
              Fare<span className="text-primary">Flow</span>
            </span>
          </Link>
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight text-secondary sm:text-3xl">
            Live vs. Simulated Architecture
          </h1>
          <p className="text-sm text-muted-foreground">
            Clear disclosure of what runs live on Fiber Network &amp; Nervos CKB
            versus what is simulated for local discovery and hardware demoing.
          </p>
        </div>

        <Card className="overflow-hidden border-border/80 shadow-xs">
          <CardHeader className="border-b bg-muted/30">
            <CardTitle className="text-base">
              System Boundary Comparison
            </CardTitle>
            <CardDescription>
              Every payment, refund, and balance check is live; BLE proximity
              and ESP32 hardware are simulated.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground">
                    <th className="px-4 py-3">Component</th>
                    <th className="px-4 py-3">Mode</th>
                    <th className="px-4 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {BOUNDARY_ROWS.map((row) => {
                    const isLive = row.mode === "Live / Real";
                    return (
                      <tr key={row.component} className="align-top">
                        <td className="px-4 py-3.5 font-semibold text-foreground">
                          {row.component}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              isLive
                                ? "bg-teal-500/15 text-teal-700"
                                : "bg-primary/10 text-primary"
                            }`}
                          >
                            <HugeiconsIcon
                              icon={
                                isLive
                                  ? CheckmarkCircle02Icon
                                  : InformationCircleIcon
                              }
                              strokeWidth={2}
                              className="size-3.5"
                            />
                            <span>{row.mode}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs/relaxed text-muted-foreground">
                          {row.details}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
