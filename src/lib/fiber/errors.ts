export type FiberErrorCode =
  | "BROWSER_FORBIDDEN"
  | "NODE_UNREACHABLE"
  | "RPC_TIMEOUT"
  | "UNAUTHORIZED"
  | "NO_ACTIVE_CHANNELS"
  | "INSUFFICIENT_LIQUIDITY"
  | "NO_ROUTE_FOUND"
  | "PAYMENT_NOT_FOUND"
  | "INVOICE_NOT_FOUND"
  | "INVOICE_EXPIRED"
  | "INVOICE_CANCELLED"
  | "INVALID_INVOICE"
  | "INVALID_AMOUNT"
  | "RPC_ERROR";

export class FiberServiceError extends Error {
  readonly code: FiberErrorCode;
  readonly userMessage: string;
  readonly rpcCode?: number;
  readonly rpcData?: unknown;

  constructor(
    code: FiberErrorCode,
    message: string,
    userMessage: string,
    options?: { rpcCode?: number; rpcData?: unknown; cause?: unknown }
  ) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "FiberServiceError";
    this.code = code;
    this.userMessage = userMessage;
    this.rpcCode = options?.rpcCode;
    this.rpcData = options?.rpcData;
  }
}

export function classifyFiberRpcError(
  rawMessage: string,
  rpcCode?: number,
  rpcData?: unknown
): FiberServiceError {
  const lower = rawMessage.toLowerCase();

  if (lower.includes("invoice") && (lower.includes("not found") || lower.includes("notfound"))) {
    return new FiberServiceError(
      "INVOICE_NOT_FOUND",
      rawMessage,
      "Payment request could not be found. Please generate a fresh payment.",
      { rpcCode, rpcData }
    );
  }

  if (lower.includes("payment") && (lower.includes("not found") || lower.includes("notfound"))) {
    return new FiberServiceError(
      "PAYMENT_NOT_FOUND",
      rawMessage,
      "Payment record was not found on the payment node.",
      { rpcCode, rpcData }
    );
  }

  if (
    lower.includes("not found") ||
    lower.includes("notfound")
  ) {
    return new FiberServiceError(
      "PAYMENT_NOT_FOUND",
      rawMessage,
      "Payment record was not found on the payment node.",
      { rpcCode, rpcData }
    );
  }

  if (
    lower.includes("no path") ||
    lower.includes("failed to build route") ||
    lower.includes("no route")
  ) {
    return new FiberServiceError(
      "NO_ROUTE_FOUND",
      rawMessage,
      "Unable to reach the recipient right now. Payment route or active channel is unavailable.",
      { rpcCode, rpcData }
    );
  }

  if (lower.includes("insufficient") || lower.includes("not enough")) {
    return new FiberServiceError(
      "INSUFFICIENT_LIQUIDITY",
      rawMessage,
      "Available balance is insufficient to complete this payment.",
      { rpcCode, rpcData }
    );
  }

  if (lower.includes("expired")) {
    return new FiberServiceError(
      "INVOICE_EXPIRED",
      rawMessage,
      "This payment request has expired. Please start a new payment.",
      { rpcCode, rpcData }
    );
  }

  if (lower.includes("cancel")) {
    return new FiberServiceError(
      "INVOICE_CANCELLED",
      rawMessage,
      "This payment request was cancelled.",
      { rpcCode, rpcData }
    );
  }

  if (
    lower.includes("parse") ||
    lower.includes("bech32") ||
    lower.includes("invalid invoice") ||
    lower.includes("malformed")
  ) {
    return new FiberServiceError(
      "INVALID_INVOICE",
      rawMessage,
      "That payment request code is invalid. Please check and paste it again.",
      { rpcCode, rpcData }
    );
  }

  return new FiberServiceError(
    "RPC_ERROR",
    rawMessage,
    "Payment processing encountered an error. Please try again.",
    { rpcCode, rpcData }
  );
}
