import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { users } from "./users";

export const FUEL_TYPES = ["PMS", "AGO", "DPK"] as const;
export type FuelType = (typeof FUEL_TYPES)[number];

export const stations = sqliteTable(
  "stations",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text("name").notNull(),
    address: text("address").notNull(),
    city: text("city").notNull(),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => users.id),
    fiberNodePubkey: text("fiber_node_pubkey"),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [index("stations_owner_user_id_idx").on(table.ownerUserId)]
);

export const pumps = sqliteTable(
  "pumps",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    stationId: text("station_id")
      .notNull()
      .references(() => stations.id, { onDelete: "cascade" }),
    pumpNumber: text("pump_number").notNull(),
    qrCode: text("qr_code").notNull().unique(),
    fuelType: text("fuel_type", { enum: FUEL_TYPES }).notNull(),
    pricePerLitre: text("price_per_litre"),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [index("pumps_station_id_idx").on(table.stationId)]
);
