import { eq } from "drizzle-orm";
import { getUserWalletBalanceSummary } from "@/features/transactions/queries";
import { DEFAULT_ASSET, getAssetMetadata } from "@/lib/currencies";
import { db as defaultDb, transactions } from "@/lib/db";
import {
  decimalToHexQuantity,
  encodeCkbScriptMolecule,
  extractInvoiceUdtScriptHex,
  FiberServiceError,
  formatSmallestUnit,
  getPayeeFiberClient,
  getPayerFiberClient,
  hexToBigInt,
  inferCurrencyFromChainHash,
  isFiberDemoMode,
  normalizeHash256,
  type CkbScript,
  type FiberNodeInfo,
  type FiberPaymentResult,
  type GetInvoiceResult,
} from "@/lib/fiber";
import type {
  CreatePaymentInvoiceInput,
  CreatePaymentInvoiceResult,
  ExecuteManagedPaymentResult,
  ExecuteWalletWithdrawalInput,
  ParsedWithdrawalInvoice,
  PaymentOrchestratorDeps,
  TransactionRecord,
} from "./types";

const POSITIVE_INT_REGEX = /^\d+$/;

function resolveDeps(deps?: PaymentOrchestratorDeps) {
  return {
    db: deps?.db ?? defaultDb,
    payeeClient: deps?.payeeClient ?? getPayeeFiberClient(),
    payerClient: deps?.payerClient ?? getPayerFiberClient(),
    pollAttempts: deps?.pollAttempts ?? 5,
    pollDelayMs: deps?.pollDelayMs ?? 300,
  };
}

function assertValidPaymentInput(input: CreatePaymentInvoiceInput): void {
  if (!input.idempotencyKey.trim()) {
    throw new FiberServiceError(
      "INVALID_AMOUNT",
      "idempotencyKey is required",
      "Invalid payment request reference."
    );
  }
  const trimmedAmount = input.amount.trim();
  if (!POSITIVE_INT_REGEX.test(trimmedAmount) || BigInt(trimmedAmount) <= 0n) {
    throw new FiberServiceError(
      "INVALID_AMOUNT",
      `Payment amount must be a positive integer string, got "${input.amount}"`,
      "Payment amount must be greater than zero."
    );
  }
}

export function resolveAssetUdtScript(
  asset: string,
  nodeInfo: FiberNodeInfo
): CkbScript | undefined {
  const normalized = asset.trim().toUpperCase();
  if (!normalized || normalized === "CKB") {
    return undefined;
  }

  const match = nodeInfo.udt_cfg_infos.find(
    (udt) => udt.name.trim().toUpperCase() === normalized
  );
  if (!match) {
    throw new FiberServiceError(
      "INVALID_AMOUNT",
      `Asset "${asset}" is not configured on this Fiber node`,
      `Payment asset (${normalized}) is not enabled on the payment node yet.`
    );
  }

  return match.script;
}

function isUniqueConstraintError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return msg.includes("unique") || msg.includes("constraint");
}

function delay(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function createPaymentInvoice(
  input: CreatePaymentInvoiceInput,
  deps?: PaymentOrchestratorDeps
): Promise<CreatePaymentInvoiceResult> {
  assertValidPaymentInput(input);
  const { db, payeeClient } = resolveDeps(deps);
  const idempotencyKey = input.idempotencyKey.trim();
  const asset = (input.asset ?? DEFAULT_ASSET).trim().toUpperCase();

  const existing = await db.query.transactions.findFirst({
    where: eq(transactions.idempotencyKey, idempotencyKey),
  });

  if (existing) {
    if (existing.status === "pending" || existing.status === "processing") {
      const synced = await verifyTransactionWithFiber(existing.id, deps);
      return { transaction: synced, created: false };
    }
    return { transaction: existing, created: false };
  }

  let paymentHash: string;
  let invoiceAddress: string;

  if (isFiberDemoMode() && !deps?.payeeClient) {
    paymentHash = `0x${crypto.randomUUID().replace(/-/g, "").padEnd(64, "0")}`;
    invoiceAddress = `fibt_demo_${crypto.randomUUID()}`;
  } else {
    const nodeInfo = await payeeClient.nodeInfo();
    const currency = inferCurrencyFromChainHash(nodeInfo.chain_hash);
    const udtTypeScript = resolveAssetUdtScript(asset, nodeInfo);

    const invoiceResult = await payeeClient.newInvoice({
      amount: decimalToHexQuantity(input.amount.trim()),
      currency,
      description: input.description ?? `FareFlow ${input.purpose}`,
      expiry: decimalToHexQuantity(BigInt(input.expirySeconds ?? 900)),
      ...(udtTypeScript ? { udt_type_script: udtTypeScript } : {}),
    });

    paymentHash = normalizeHash256(
      invoiceResult.invoice.data.payment_hash
    );
    invoiceAddress = invoiceResult.invoice_address;
  }
  const now = new Date();

  try {
    const [inserted] = await db
      .insert(transactions)
      .values({
        idempotencyKey,
        payerUserId: input.payerUserId,
        recipientUserId: input.recipientUserId ?? null,
        purpose: input.purpose,
        destinationType: input.destinationType,
        vehicleId: input.vehicleId ?? null,
        stationId: input.stationId ?? null,
        pumpId: input.pumpId ?? null,
        amount: input.amount.trim(),
        asset,
        status: "pending",
        fiberPaymentHash: paymentHash,
        fiberInvoice: invoiceAddress,
        fiberPreimage: null,
        failureReason: null,
        verifiedAt: null,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return { transaction: inserted, created: true };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      const raced = await db.query.transactions.findFirst({
        where: eq(transactions.idempotencyKey, idempotencyKey),
      });
      if (raced) {
        return { transaction: raced, created: false };
      }
    }
    throw error;
  }
}

export async function verifyTransactionWithFiber(
  transactionId: string,
  deps?: PaymentOrchestratorDeps
): Promise<TransactionRecord> {
  const { db, payeeClient, payerClient } = resolveDeps(deps);

  const tx = await db.query.transactions.findFirst({
    where: eq(transactions.id, transactionId),
  });

  if (!tx) {
    throw new FiberServiceError(
      "PAYMENT_NOT_FOUND",
      `Transaction "${transactionId}" not found`,
      "Transaction record was not found."
    );
  }

  // Never downgrade an already verified settlement
  if (tx.status === "succeeded" && tx.verifiedAt !== null) {
    return tx;
  }

  if (!tx.fiberPaymentHash) {
    return tx;
  }

  if (isFiberDemoMode() && !deps?.payeeClient && !deps?.payerClient) {
    const now = new Date();
    const [updated] = await db
      .update(transactions)
      .set({
        status: "succeeded",
        fiberPreimage:
          tx.fiberPreimage ??
          `0x${crypto.randomUUID().replace(/-/g, "").padEnd(64, "d")}`,
        failureReason: null,
        verifiedAt: now,
        updatedAt: now,
      })
      .where(eq(transactions.id, tx.id))
      .returning();
    return updated;
  }

  let payment: FiberPaymentResult | null = null;
  try {
    payment = await payerClient.getPayment(tx.fiberPaymentHash);
  } catch (error) {
    if (
      !(error instanceof FiberServiceError) ||
      error.code !== "PAYMENT_NOT_FOUND"
    ) {
      throw error;
    }
  }

  let invoice: GetInvoiceResult | null = null;
  try {
    invoice = await payeeClient.getInvoice(tx.fiberPaymentHash);
  } catch (error) {
    if (
      !(error instanceof FiberServiceError) ||
      error.code !== "INVOICE_NOT_FOUND"
    ) {
      throw error;
    }
  }

  const now = new Date();
  const isPaidByPayment =
    payment?.status === "Success" && Boolean(payment.payment_preimage);
  const isPaidByInvoice = invoice?.status === "Paid";

  if (isPaidByPayment || isPaidByInvoice) {
    const [updated] = await db
      .update(transactions)
      .set({
        status: "succeeded",
        fiberPreimage: payment?.payment_preimage ?? tx.fiberPreimage,
        failureReason: null,
        verifiedAt: now,
        updatedAt: now,
      })
      .where(eq(transactions.id, tx.id))
      .returning();

    return updated;
  }

  if (payment?.status === "Failed") {
    const [updated] = await db
      .update(transactions)
      .set({
        status: "failed",
        failureReason:
          payment.failed_error ?? "Payment failed during Fiber routing.",
        verifiedAt: null,
        updatedAt: now,
      })
      .where(eq(transactions.id, tx.id))
      .returning();

    return updated;
  }

  if (invoice?.status === "Expired" || invoice?.status === "Cancelled") {
    const [updated] = await db
      .update(transactions)
      .set({
        status: "expired",
        failureReason:
          invoice.status === "Cancelled"
            ? "Payment request was cancelled."
            : "Payment request expired before settlement.",
        verifiedAt: null,
        updatedAt: now,
      })
      .where(eq(transactions.id, tx.id))
      .returning();

    return updated;
  }

  return tx;
}

export async function executeManagedPayment(
  input: CreatePaymentInvoiceInput,
  deps?: PaymentOrchestratorDeps
): Promise<ExecuteManagedPaymentResult> {
  assertValidPaymentInput(input);
  const { db, payeeClient, payerClient, pollAttempts, pollDelayMs } =
    resolveDeps(deps);
  const idempotencyKey = input.idempotencyKey.trim();

  const existing = await db.query.transactions.findFirst({
    where: eq(transactions.idempotencyKey, idempotencyKey),
  });

  if (existing) {
    if (
      existing.status === "succeeded" ||
      existing.status === "failed" ||
      existing.status === "expired"
    ) {
      return { transaction: existing, wasDuplicate: true };
    }
    if (existing.status === "processing" && existing.fiberPaymentHash) {
      const synced = await verifyTransactionWithFiber(existing.id, deps);
      return { transaction: synced, wasDuplicate: true };
    }
  }

  const { transaction: createdOrExisting } = await createPaymentInvoice(
    input,
    deps
  );

  if (
    createdOrExisting.status === "succeeded" ||
    createdOrExisting.status === "failed" ||
    createdOrExisting.status === "expired"
  ) {
    return { transaction: createdOrExisting, wasDuplicate: true };
  }

  if (!createdOrExisting.fiberInvoice) {
    throw new FiberServiceError(
      "RPC_ERROR",
      `Transaction "${createdOrExisting.id}" missing fiberInvoice`,
      "Unable to start payment without an active invoice."
    );
  }

  const now = new Date();

  if (isFiberDemoMode() && !deps?.payeeClient && !deps?.payerClient) {
    const [updated] = await db
      .update(transactions)
      .set({
        status: "succeeded",
        fiberPreimage: `0x${crypto.randomUUID().replace(/-/g, "").padEnd(64, "d")}`,
        failureReason: null,
        verifiedAt: now,
        updatedAt: now,
      })
      .where(eq(transactions.id, createdOrExisting.id))
      .returning();
    return { transaction: updated, wasDuplicate: false };
  }

  const [processingTx] = await db
    .update(transactions)
    .set({
      status: "processing",
      updatedAt: now,
    })
    .where(eq(transactions.id, createdOrExisting.id))
    .returning();

  let tx = processingTx;

  try {
    const [payeeInfo, payerInfo] = await Promise.all([
      payeeClient.nodeInfo(),
      payerClient.nodeInfo(),
    ]);

    const sendResult = await payerClient.sendPayment({
      invoice: tx.fiberInvoice!,
      allow_self_payment:
        payerInfo.pubkey === payeeInfo.pubkey ? true : undefined,
    });

    if (sendResult.status === "Failed") {
      const [failedTx] = await db
        .update(transactions)
        .set({
          status: "failed",
          failureReason:
            sendResult.failed_error ?? "Payment failed during Fiber routing.",
          verifiedAt: null,
          updatedAt: new Date(),
        })
        .where(eq(transactions.id, tx.id))
        .returning();

      return { transaction: failedTx, wasDuplicate: false };
    }

    for (let attempt = 0; attempt < pollAttempts; attempt++) {
      tx = await verifyTransactionWithFiber(tx.id, deps);
      if (tx.status !== "processing") {
        break;
      }
      if (attempt < pollAttempts - 1) {
        await delay(pollDelayMs);
      }
    }

    return { transaction: tx, wasDuplicate: false };
  } catch (error) {
    const fiberError =
      error instanceof FiberServiceError
        ? error
        : new FiberServiceError(
            "RPC_ERROR",
            error instanceof Error ? error.message : String(error),
            "Payment could not be completed. Please try again.",
            { cause: error }
          );

    const [failedTx] = await db
      .update(transactions)
      .set({
        status: "failed",
        failureReason: fiberError.userMessage,
        verifiedAt: null,
        updatedAt: new Date(),
      })
      .where(eq(transactions.id, tx.id))
      .returning();

    return { transaction: failedTx, wasDuplicate: false, error: fiberError };
  }
}

export async function parseExternalWithdrawalInvoice(
  rawInvoice: string,
  deps?: PaymentOrchestratorDeps,
  expectedAsset: string = DEFAULT_ASSET
): Promise<ParsedWithdrawalInvoice> {
  const trimmed = rawInvoice.trim();
  if (!trimmed) {
    throw new FiberServiceError(
      "INVALID_INVOICE",
      "Withdrawal invoice string is empty",
      "Please paste a valid payment request code from your external wallet."
    );
  }

  const asset = expectedAsset.trim().toUpperCase() || DEFAULT_ASSET;
  const { payerClient } = resolveDeps(deps);
  const [parsed, nodeInfo] = await Promise.all([
    payerClient.parseInvoice(trimmed),
    payerClient.nodeInfo(),
  ]);

  if (!parsed.invoice.amount) {
    throw new FiberServiceError(
      "INVALID_AMOUNT",
      "Withdrawal invoice does not specify an amount",
      "Payment request must include a specific withdrawal amount."
    );
  }

  const expectedUdtScript = resolveAssetUdtScript(asset, nodeInfo);
  const invoiceUdtHex = extractInvoiceUdtScriptHex(parsed.invoice);

  if (expectedUdtScript) {
    const expectedHex = encodeCkbScriptMolecule(expectedUdtScript);
    if (!invoiceUdtHex || invoiceUdtHex !== expectedHex) {
      throw new FiberServiceError(
        "INVALID_INVOICE",
        `Withdrawal invoice UDT script (${invoiceUdtHex ?? "native CKB"}) does not match expected ${asset} script (${expectedHex})`,
        `This payment request is not for ${asset}. Please generate a ${asset} payment request in your external wallet.`
      );
    }
  } else if (invoiceUdtHex !== null) {
    throw new FiberServiceError(
      "INVALID_INVOICE",
      `Expected native CKB invoice, but received UDT script ${invoiceUdtHex}`,
      "This payment request is for a token asset, not CKB."
    );
  }

  const amountBig = hexToBigInt(parsed.invoice.amount);
  if (amountBig <= 0n) {
    throw new FiberServiceError(
      "INVALID_AMOUNT",
      `Withdrawal invoice amount must be positive, got ${parsed.invoice.amount}`,
      "Withdrawal amount must be greater than zero."
    );
  }

  const amountShannons = amountBig.toString(10);
  const meta = getAssetMetadata(asset);

  return {
    invoice: trimmed,
    paymentHash: normalizeHash256(parsed.invoice.data.payment_hash),
    amountShannons,
    amountFormatted: formatSmallestUnit(amountShannons, meta.decimals),
    asset,
  };
}

export async function executeWalletWithdrawal(
  input: ExecuteWalletWithdrawalInput,
  deps?: PaymentOrchestratorDeps
): Promise<ExecuteManagedPaymentResult> {
  const idempotencyKey = input.idempotencyKey.trim();
  if (!idempotencyKey) {
    throw new FiberServiceError(
      "INVALID_AMOUNT",
      "idempotencyKey is required for withdrawal",
      "Invalid withdrawal request reference."
    );
  }

  const { db, payerClient, pollAttempts, pollDelayMs } = resolveDeps(deps);
  const asset = (input.asset ?? DEFAULT_ASSET).trim().toUpperCase();

  const existing = await db.query.transactions.findFirst({
    where: eq(transactions.idempotencyKey, idempotencyKey),
  });

  if (existing) {
    if (
      existing.status === "succeeded" ||
      existing.status === "failed" ||
      existing.status === "expired"
    ) {
      return { transaction: existing, wasDuplicate: true };
    }
    if (existing.status === "processing" && existing.fiberPaymentHash) {
      const synced = await verifyTransactionWithFiber(existing.id, deps);
      return { transaction: synced, wasDuplicate: true };
    }
  }

  const parsed = await parseExternalWithdrawalInvoice(
    input.invoice,
    deps,
    asset
  );

  const existingByHash = await db.query.transactions.findFirst({
    where: eq(transactions.fiberPaymentHash, parsed.paymentHash),
  });

  if (existingByHash && existingByHash.id !== existing?.id) {
    throw new FiberServiceError(
      "INVALID_INVOICE",
      `Payment hash ${parsed.paymentHash} already exists on transaction ${existingByHash.id}`,
      existingByHash.purpose === "wallet_topup"
        ? "Cannot withdraw to a FareFlow top-up request. Paste an external wallet request instead."
        : "This payment request has already been used."
    );
  }

  const balance = await getUserWalletBalanceSummary(
    { userId: input.userId, asset },
    db
  );

  if (BigInt(parsed.amountShannons) > BigInt(balance.availableShannons)) {
    throw new FiberServiceError(
      "INSUFFICIENT_LIQUIDITY",
      `User ${input.userId} requested withdrawal of ${parsed.amountShannons} shannons with ${balance.availableShannons} available`,
      `Insufficient wallet balance (${balance.availableFormatted} ${asset} available, ${parsed.amountFormatted} ${asset} requested).`
    );
  }

  const now = new Date();
  const [inserted] = await db
    .insert(transactions)
    .values({
      idempotencyKey,
      payerUserId: input.userId,
      recipientUserId: null,
      purpose: "wallet_withdrawal",
      destinationType: "external_wallet",
      amount: parsed.amountShannons,
      asset,
      status: "processing",
      fiberPaymentHash: parsed.paymentHash,
      fiberInvoice: parsed.invoice,
      fiberPreimage: null,
      failureReason: null,
      verifiedAt: null,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  let tx = inserted;

  try {
    const sendResult = await payerClient.sendPayment({
      invoice: parsed.invoice,
    });

    if (sendResult.status === "Failed") {
      const [failedTx] = await db
        .update(transactions)
        .set({
          status: "failed",
          failureReason:
            sendResult.failed_error ?? "Withdrawal failed during payment routing.",
          verifiedAt: null,
          updatedAt: new Date(),
        })
        .where(eq(transactions.id, tx.id))
        .returning();

      return { transaction: failedTx, wasDuplicate: false };
    }

    for (let attempt = 0; attempt < pollAttempts; attempt++) {
      tx = await verifyTransactionWithFiber(tx.id, deps);
      if (tx.status !== "processing") {
        break;
      }
      if (attempt < pollAttempts - 1) {
        await delay(pollDelayMs);
      }
    }

    return { transaction: tx, wasDuplicate: false };
  } catch (error) {
    const fiberError =
      error instanceof FiberServiceError
        ? error
        : new FiberServiceError(
            "RPC_ERROR",
            error instanceof Error ? error.message : String(error),
            "Withdrawal could not be completed. Please try again.",
            { cause: error }
          );

    const [failedTx] = await db
      .update(transactions)
      .set({
        status: "failed",
        failureReason: fiberError.userMessage,
        verifiedAt: null,
        updatedAt: new Date(),
      })
      .where(eq(transactions.id, tx.id))
      .returning();

    return { transaction: failedTx, wasDuplicate: false, error: fiberError };
  }
}
