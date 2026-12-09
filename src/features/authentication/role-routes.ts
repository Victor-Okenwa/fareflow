import type { UserRoleType } from "@/lib/db/schema/users";

export const ROLE_LABELS: Record<UserRoleType, string> = {
  passenger: "Passenger",
  driver: "Driver",
  station_cashier: "Station Cashier",
  station_manager: "Station Manager",
};

export function getHomePathForRole(role: UserRoleType): string {
  switch (role) {
    case "passenger":
      return "/passenger";
    case "driver":
      return "/driver";
    case "station_cashier":
    case "station_manager":
      return "/business";
  }
}

export function isSafeRelativeRedirect(path: string | null | undefined): path is string {
  return Boolean(path && path.startsWith("/") && !path.startsWith("//"));
}
