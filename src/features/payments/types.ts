import type { Database } from "@/lib/db";
import type {
  DestinationType,
  TransactionPurpose,
  transactions,
} from "@/lib/db/schema";
import type { FiberRpcClient, FiberServiceError } from "@/lib/fiber";

export type TransactionRecord = typeof transactions.$inferSelect;

export interface CreatePaymentInvoiceInput {
  idempotencyKey: string;
  payerUserId: string;
  recipientUserId?: string;
  purpose: TransactionPurpose;
  destinationType: DestinationType;
  vehicleId?: string;
  stationId?: string;
  pumpId?: string;
  /** Exact smallest-unit positive integer string (e.g. shannons for CKB) */
  amount: string;
  asset?: string;
  description?: string;
  expirySeconds?: number;
}

export interface CreatePaymentInvoiceResult {
  transaction: TransactionRecord;
  created: boolean;
}

export interface ExecuteManagedPaymentResult {
  transaction: TransactionRecord;
  wasDuplicate: boolean;
  error?: FiberServiceError;
}

export interface ParsedWithdrawalInvoice {
  invoice: string;
  paymentHash: string;
  amountShannons: string;
  amountFormatted: string;
  asset: string;
}

export interface ExecuteWalletWithdrawalInput {
  idempotencyKey: string;
  userId: string;
  invoice: string;
  asset?: string;
}

export interface PaymentOrchestratorDeps {
  db?: Database;
  payeeClient?: FiberRpcClient;
  payerClient?: FiberRpcClient;
  pollAttempts?: number;
  pollDelayMs?: number;
}
