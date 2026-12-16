import { formatSmallestUnit } from "@/lib/fiber/hex";

export interface BeaconPayloadSource {
  id: string;
  status: string;
  verifiedAt: Date | number | string | null;
  amount: string;
  asset: string;
  vehicleDisplayCode?: string | null;
}

/**
 * Formats an ASCII-safe Wokwi ESP32 serial confirmation line strictly for
 * backend-verified succeeded transactions (`status === "succeeded"` and
 * `verifiedAt !== null`).
 *
 * Uses ASCII `NGN 200.00` instead of `₦` because Adafruit SSD1306's default
 * 5x7 font only supports printable ASCII (0x20-0x7E).
 */
export function buildWokwiSerialCommand(
  tx: BeaconPayloadSource
): string | null {
  if (tx.status !== "succeeded" || tx.verifiedAt == null) {
    return null;
  }

  const asset = (tx.asset || "NGN").trim().toUpperCase();
  const formatted = formatSmallestUnit(tx.amount, 8);
  const amountLabel =
    asset === "NGN"
      ? `NGN ${Number(formatted).toLocaleString("en-US", {
          minimumFractionDigits: formatted.includes(".") ? 2 : 2,
          maximumFractionDigits: 2,
        })}`
      : `${formatted} ${asset}`;

  const code = (tx.vehicleDisplayCode?.trim() || "VEHICLE")
    .replace(/\|/g, "")
    .toUpperCase();
  const receiptRef = `FF-${tx.id.slice(0, 6).toUpperCase()}`;

  return `CONFIRM|${code}|${amountLabel}|${receiptRef}`;
}
