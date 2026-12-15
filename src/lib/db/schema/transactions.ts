import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { FUEL_TYPES, pumps, stations } from "./stations";
import { users } from "./users";
import { vehicles } from "./vehicles";

export const TRANSACTION_PURPOSES = [
  "transport_fare",
  "fuel_payment",
  "refund",
  "wallet_topup",
  "wallet_withdrawal",
] as const;
export type TransactionPurpose = (typeof TRANSACTION_PURPOSES)[number];

export const DESTINATION_TYPES = [
  "vehicle",
  "station_pump",
  "user_refund",
  "user_wallet",
  "external_wallet",
] as const;
export type DestinationType = (typeof DESTINATION_TYPES)[number];

export const TRANSACTION_STATUSES = [
  "pending",
  "processing",
  "succeeded",
  "failed",
  "expired",
] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

export const FUEL_LIFECYCLE_STATUSES = [
  "initiated",
  "dispensing",
  "dispensed",
  "paid",
  "reconciled",
  "cancelled",
] as const;
export type FuelLifecycleStatus = (typeof FUEL_LIFECYCLE_STATUSES)[number];

export const REFUND_STATUSES = [
  "pending",
  "processing",
  "succeeded",
  "failed",
] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

export const transactions = sqliteTable(
  "transactions",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    payerUserId: text("payer_user_id")
      .notNull()
      .references(() => users.id),
    recipientUserId: text("recipient_user_id").references(() => users.id),
    purpose: text("purpose", { enum: TRANSACTION_PURPOSES }).notNull(),
    destinationType: text("destination_type", {
      enum: DESTINATION_TYPES,
    }).notNull(),
    vehicleId: text("vehicle_id").references(() => vehicles.id),
    stationId: text("station_id").references(() => stations.id),
    pumpId: text("pump_id").references(() => pumps.id),
    amount: text("amount").notNull(),
    asset: text("asset").notNull().default("CKB"),
    status: text("status", { enum: TRANSACTION_STATUSES })
      .notNull()
      .default("pending"),
    fiberPaymentHash: text("fiber_payment_hash").unique(),
    fiberInvoice: text("fiber_invoice"),
    fiberPreimage: text("fiber_preimage"),
    failureReason: text("failure_reason"),
    verifiedAt: integer("verified_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    index("transactions_payer_user_id_idx").on(table.payerUserId),
    index("transactions_recipient_user_id_idx").on(table.recipientUserId),
    index("transactions_vehicle_id_idx").on(table.vehicleId),
    index("transactions_station_id_idx").on(table.stationId),
    index("transactions_status_idx").on(table.status),
  ]
);

export const fuelTransactions = sqliteTable(
  "fuel_transactions",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    stationId: text("station_id")
      .notNull()
      .references(() => stations.id),
    pumpId: text("pump_id")
      .notNull()
      .references(() => pumps.id),
    driverUserId: text("driver_user_id")
      .notNull()
      .references(() => users.id),
    attendantUserId: text("attendant_user_id").references(() => users.id),
    transactionId: text("transaction_id")
      .unique()
      .references(() => transactions.id),
    fuelType: text("fuel_type", { enum: FUEL_TYPES }).notNull(),
    unitPricePerLitre: text("unit_price_per_litre"),
    litresDispensed: text("litres_dispensed"),
    expectedAmount: text("expected_amount").notNull(),
    dispensedAmount: text("dispensed_amount"),
    lifecycleStatus: text("lifecycle_status", {
      enum: FUEL_LIFECYCLE_STATUSES,
    })
      .notNull()
      .default("initiated"),
    notes: text("notes"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    index("fuel_transactions_station_id_idx").on(table.stationId),
    index("fuel_transactions_pump_id_idx").on(table.pumpId),
    index("fuel_transactions_driver_user_id_idx").on(table.driverUserId),
  ]
);

export const refunds = sqliteTable(
  "refunds",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    originalTransactionId: text("original_transaction_id")
      .notNull()
      .references(() => transactions.id),
    refundTransactionId: text("refund_transaction_id")
      .unique()
      .references(() => transactions.id),
    stationId: text("station_id")
      .notNull()
      .references(() => stations.id),
    initiatedByUserId: text("initiated_by_user_id")
      .notNull()
      .references(() => users.id),
    approvedByUserId: text("approved_by_user_id").references(() => users.id),
    amount: text("amount").notNull(),
    asset: text("asset").notNull().default("CKB"),
    reason: text("reason").notNull(),
    status: text("status", { enum: REFUND_STATUSES })
      .notNull()
      .default("pending"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    index("refunds_original_transaction_id_idx").on(table.originalTransactionId),
    index("refunds_station_id_idx").on(table.stationId),
  ]
);
