import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { stations } from "./stations";
import { users } from "./users";

export const VEHICLE_TYPES = ["keke", "bus", "taxi", "shuttle"] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

export const DEVICE_TYPES = ["vehicle_beacon", "station_beacon"] as const;
export type DeviceType = (typeof DEVICE_TYPES)[number];

export const DEVICE_STATUSES = ["online", "offline"] as const;
export type DeviceStatus = (typeof DEVICE_STATUSES)[number];

export const vehicles = sqliteTable(
  "vehicles",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    driverUserId: text("driver_user_id")
      .notNull()
      .references(() => users.id),
    vehicleType: text("vehicle_type", { enum: VEHICLE_TYPES }).notNull(),
    plateNumber: text("plate_number").notNull().unique(),
    displayCode: text("display_code").notNull(),
    routeLabel: text("route_label"),
    defaultFare: text("default_fare").notNull(),
    asset: text("asset").notNull().default("CKB"),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    index("vehicles_driver_user_id_idx").on(table.driverUserId),
    index("vehicles_display_code_idx").on(table.displayCode),
  ]
);

export const devices = sqliteTable(
  "devices",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    deviceCode: text("device_code").notNull().unique(),
    deviceType: text("device_type", { enum: DEVICE_TYPES }).notNull(),
    vehicleId: text("vehicle_id").references(() => vehicles.id, {
      onDelete: "set null",
    }),
    stationId: text("station_id").references(() => stations.id, {
      onDelete: "set null",
    }),
    isSimulated: integer("is_simulated", { mode: "boolean" })
      .notNull()
      .default(true),
    status: text("status", { enum: DEVICE_STATUSES })
      .notNull()
      .default("online"),
    lastSeenAt: integer("last_seen_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    index("devices_vehicle_id_idx").on(table.vehicleId),
    index("devices_station_id_idx").on(table.stationId),
  ]
);
