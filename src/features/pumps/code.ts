/**
 * Auto-generates a pump code from the first letter of each word in the station
 * name followed by the numbers found in the pump name (e.g. "FareFlow Demo Station"
 * + "Pump 3" -> "FDS3").
 */
export function generatePumpCode(
  stationName: string,
  pumpNumber: string
): string {
  const words = stationName
    .trim()
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  const initials = words.map((w) => w[0]!.toUpperCase()).join("") || "STN";
  const digits = pumpNumber.replace(/\D/g, "");
  return digits ? `${initials}${digits}` : `${initials}1`;
}
