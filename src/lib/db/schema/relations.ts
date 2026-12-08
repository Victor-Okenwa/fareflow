import { relations } from "drizzle-orm";
import { pumps, stations } from "./stations";
import { fuelTransactions, refunds, transactions } from "./transactions";
import { driverProfiles, sessions, userRoles, users } from "./users";
import { devices, vehicles } from "./vehicles";

export const usersRelations = relations(users, ({ one, many }) => ({
  roles: many(userRoles),
  sessions: many(sessions),
  driverProfile: one(driverProfiles, {
    fields: [users.id],
    references: [driverProfiles.userId],
  }),
  vehicles: many(vehicles),
  ownedStations: many(stations, { relationName: "ownedStations" }),
  payerTransactions: many(transactions, { relationName: "payerTransactions" }),
  recipientTransactions: many(transactions, {
    relationName: "recipientTransactions",
  }),
  driverFuelTransactions: many(fuelTransactions, {
    relationName: "driverFuelTransactions",
  }),
  attendantFuelTransactions: many(fuelTransactions, {
    relationName: "attendantFuelTransactions",
  }),
  initiatedRefunds: many(refunds, { relationName: "initiatedRefunds" }),
  approvedRefunds: many(refunds, { relationName: "approvedRefunds" }),
}));

export const userRolesRelations = relations(userRoles, ({ one }) => ({
  user: one(users, {
    fields: [userRoles.userId],
    references: [users.id],
  }),
  station: one(stations, {
    fields: [userRoles.stationId],
    references: [stations.id],
    relationName: "stationStaffRoles",
  }),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, {
    fields: [sessions.userId],
    references: [users.id],
  }),
}));

export const driverProfilesRelations = relations(driverProfiles, ({ one }) => ({
  user: one(users, {
    fields: [driverProfiles.userId],
    references: [users.id],
  }),
}));

export const stationsRelations = relations(stations, ({ one, many }) => ({
  owner: one(users, {
    fields: [stations.ownerUserId],
    references: [users.id],
    relationName: "ownedStations",
  }),
  staffRoles: many(userRoles, { relationName: "stationStaffRoles" }),
  pumps: many(pumps),
  devices: many(devices),
  transactions: many(transactions),
  fuelTransactions: many(fuelTransactions),
  refunds: many(refunds),
}));

export const pumpsRelations = relations(pumps, ({ one, many }) => ({
  station: one(stations, {
    fields: [pumps.stationId],
    references: [stations.id],
  }),
  transactions: many(transactions),
  fuelTransactions: many(fuelTransactions),
}));

export const vehiclesRelations = relations(vehicles, ({ one, many }) => ({
  driver: one(users, {
    fields: [vehicles.driverUserId],
    references: [users.id],
  }),
  devices: many(devices),
  transactions: many(transactions),
}));

export const devicesRelations = relations(devices, ({ one }) => ({
  vehicle: one(vehicles, {
    fields: [devices.vehicleId],
    references: [vehicles.id],
  }),
  station: one(stations, {
    fields: [devices.stationId],
    references: [stations.id],
  }),
}));

export const transactionsRelations = relations(transactions, ({ one, many }) => ({
  payer: one(users, {
    fields: [transactions.payerUserId],
    references: [users.id],
    relationName: "payerTransactions",
  }),
  recipient: one(users, {
    fields: [transactions.recipientUserId],
    references: [users.id],
    relationName: "recipientTransactions",
  }),
  vehicle: one(vehicles, {
    fields: [transactions.vehicleId],
    references: [vehicles.id],
  }),
  station: one(stations, {
    fields: [transactions.stationId],
    references: [stations.id],
  }),
  pump: one(pumps, {
    fields: [transactions.pumpId],
    references: [pumps.id],
  }),
  fuelTransaction: one(fuelTransactions, {
    fields: [transactions.id],
    references: [fuelTransactions.transactionId],
  }),
  refundsOnOriginal: many(refunds, {
    relationName: "originalTransactionRefunds",
  }),
  refundReturnFor: one(refunds, {
    fields: [transactions.id],
    references: [refunds.refundTransactionId],
    relationName: "refundReturnTransaction",
  }),
}));

export const fuelTransactionsRelations = relations(
  fuelTransactions,
  ({ one }) => ({
    station: one(stations, {
      fields: [fuelTransactions.stationId],
      references: [stations.id],
    }),
    pump: one(pumps, {
      fields: [fuelTransactions.pumpId],
      references: [pumps.id],
    }),
    driver: one(users, {
      fields: [fuelTransactions.driverUserId],
      references: [users.id],
      relationName: "driverFuelTransactions",
    }),
    attendant: one(users, {
      fields: [fuelTransactions.attendantUserId],
      references: [users.id],
      relationName: "attendantFuelTransactions",
    }),
    transaction: one(transactions, {
      fields: [fuelTransactions.transactionId],
      references: [transactions.id],
    }),
  })
);

export const refundsRelations = relations(refunds, ({ one }) => ({
  originalTransaction: one(transactions, {
    fields: [refunds.originalTransactionId],
    references: [transactions.id],
    relationName: "originalTransactionRefunds",
  }),
  refundTransaction: one(transactions, {
    fields: [refunds.refundTransactionId],
    references: [transactions.id],
    relationName: "refundReturnTransaction",
  }),
  station: one(stations, {
    fields: [refunds.stationId],
    references: [stations.id],
  }),
  initiatedBy: one(users, {
    fields: [refunds.initiatedByUserId],
    references: [users.id],
    relationName: "initiatedRefunds",
  }),
  approvedBy: one(users, {
    fields: [refunds.approvedByUserId],
    references: [users.id],
    relationName: "approvedRefunds",
  }),
}));
