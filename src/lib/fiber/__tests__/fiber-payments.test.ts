import { createClient } from "@libsql/client";
import { beforeEach, describe, expect, it } from "bun:test";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import * as schema from "@/lib/db/schema";
import { users } from "@/lib/db/schema";
import {
  createPaymentInvoice,
  executeManagedPayment,
  executeWalletWithdrawal,
  verifyTransactionWithFiber,
} from "@/features/payments";
import { getUserWalletBalanceSummary } from "@/features/transactions/queries";
import {
  formatCurrencyDisplay,
  parseCurrencyInputToSmallest,
} from "@/lib/currencies";
import {
  checkFiberReadiness,
  decimalToHexQuantity,
  encodeCkbScriptMolecule,
  extractInvoiceUdtScriptHex,
  FiberRpcClient,
  FiberServiceError,
  formatSmallestUnit,
  hexQuantityToDecimal,
  inferCurrencyFromChainHash,
  normalizeHash256,
  parseDisplayUnitToSmallest,
} from "@/lib/fiber";

const TEST_PUBKEY =
  "02ec9dd5a55f445a2e388e3d5e8de4e7b6a8b3bf7b1f72e746ffff872211b0fb4b";
const TEST_CHAIN_HASH =
  "0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606";
const SAMPLE_HASH =
  "0x1111111111111111111111111111111111111111111111111111111111111111";
const SAMPLE_PREIMAGE =
  "0x2222222222222222222222222222222222222222222222222222222222222222";

async function createTestDb() {
  const client = createClient({ url: ":memory:" });
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });

  const now = new Date();
  await db.insert(users).values([
    {
      id: "test-payer",
      fullName: "Test Passenger",
      phone: "+2348000000001",
      passwordHash: "salt:hash",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "test-payee",
      fullName: "Test Driver",
      phone: "+2348000000002",
      passwordHash: "salt:hash",
      createdAt: now,
      updatedAt: now,
    },
  ]);

  return { db, client };
}

type RpcHandler = (method: string, params: unknown[]) => unknown;

function createMockClient(handler: RpcHandler): FiberRpcClient {
  const fetchImpl = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as {
      id: number;
      method: string;
      params: unknown[];
    };

    try {
      const result = handler(body.method, body.params ?? []);
      return new Response(
        JSON.stringify({ jsonrpc: "2.0", id: body.id, result }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    } catch (error) {
      return new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          error: {
            code: -32000,
            message: error instanceof Error ? error.message : String(error),
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
  }) as typeof fetch;

  return new FiberRpcClient({
    rpcUrl: "http://mock-fiber.local:8227",
    timeoutMs: 5000,
    fetchImpl,
  });
}

function baseNodeInfo() {
  return {
    version: "0.10.1",
    commit_hash: "d9b6bbd 2026-11-14",
    pubkey: TEST_PUBKEY,
    features: [],
    node_name: null,
    addresses: [],
    chain_hash: TEST_CHAIN_HASH,
    open_channel_auto_accept_min_ckb_funding_amount: "0x2540be400",
    auto_accept_channel_ckb_funding_amount: "0x2540be400",
    default_funding_lock_script: {
      code_hash: SAMPLE_HASH,
      hash_type: "type",
      args: "0x01",
    },
    tlc_expiry_delta: "0xdbba00",
    tlc_min_value: "0x0",
    tlc_fee_proportional_millionths: "0x3e8",
    channel_count: "0x1",
    pending_channel_count: "0x0",
    peers_count: "0x1",
    udt_cfg_infos: [],
  };
}

describe("Fiber hex and unit helpers", () => {
  it("converts between decimal shannons and 0x hex quantities", () => {
    expect(decimalToHexQuantity("10000000000")).toBe("0x2540be400");
    expect(hexQuantityToDecimal("0x2540be400")).toBe("10000000000");
    expect(formatSmallestUnit("10000000000", 8)).toBe("100");
    expect(formatSmallestUnit("10500000000", 8)).toBe("105");
    expect(formatSmallestUnit("123456789", 8)).toBe("1.23456789");
  });

  it("normalizes Hash256 and infers chain currency", () => {
    expect(normalizeHash256(SAMPLE_HASH.slice(2).toUpperCase())).toBe(
      SAMPLE_HASH
    );
    expect(inferCurrencyFromChainHash(TEST_CHAIN_HASH)).toBe("Fibt");
  });

  it("parses display amounts into exact smallest-unit shannons", () => {
    expect(parseDisplayUnitToSmallest("100", 8)).toBe("10000000000");
    expect(parseDisplayUnitToSmallest("25.5", 8)).toBe("2550000000");
    expect(parseDisplayUnitToSmallest("0.00000001", 8)).toBe("1");

    for (const bad of ["0", "-5", "1.123456789", "abc", ""]) {
      expect(() => parseDisplayUnitToSmallest(bad, 8)).toThrow();
    }
  });
});

describe("Payment orchestrator invariants", () => {
  let testDb: Awaited<ReturnType<typeof createTestDb>>;

  beforeEach(async () => {
    testDb = await createTestDb();
  });

  it("settles a managed payment only after Fiber RPC confirmation", async () => {
    const client = createMockClient((method) => {
      switch (method) {
        case "node_info":
          return baseNodeInfo();
        case "new_invoice":
          return {
            invoice_address: "fibt100ckbmockinvoice",
            invoice: {
              currency: "Fibt",
              amount: "0x2540be400",
              signature: "0xsig",
              data: {
                timestamp: "0x1",
                payment_hash: SAMPLE_HASH,
                attrs: [],
              },
            },
          };
        case "send_payment":
          return {
            payment_hash: SAMPLE_HASH,
            payment_preimage: SAMPLE_PREIMAGE,
            status: "Success",
            created_at: "0x1",
            last_updated_at: "0x2",
            failed_error: null,
            fee: "0x0",
          };
        case "get_payment":
          return {
            payment_hash: SAMPLE_HASH,
            payment_preimage: SAMPLE_PREIMAGE,
            status: "Success",
            created_at: "0x1",
            last_updated_at: "0x2",
            failed_error: null,
            fee: "0x0",
          };
        case "get_invoice":
          return {
            invoice_address: "fibt100ckbmockinvoice",
            invoice: {
              currency: "Fibt",
              amount: "0x2540be400",
              signature: "0xsig",
              data: {
                timestamp: "0x1",
                payment_hash: SAMPLE_HASH,
                attrs: [],
              },
            },
            status: "Paid",
          };
        default:
          throw new Error(`Unexpected RPC method: ${method}`);
      }
    });

    const result = await executeManagedPayment(
      {
        idempotencyKey: "fare-settle-001",
        payerUserId: "test-payer",
        recipientUserId: "test-payee",
        purpose: "transport_fare",
        destinationType: "vehicle",
        amount: "10000000000",
        asset: "CKB",
      },
      {
        db: testDb.db,
        payeeClient: client,
        payerClient: client,
        pollAttempts: 2,
        pollDelayMs: 0,
      }
    );

    expect(result.wasDuplicate).toBe(false);
    expect(result.transaction.status).toBe("succeeded");
    expect(result.transaction.fiberPreimage).toBe(SAMPLE_PREIMAGE);
    expect(result.transaction.verifiedAt).not.toBeNull();
  });

  it("never marks Inflight + Open payments as succeeded (anti-fabrication)", async () => {
    const client = createMockClient((method) => {
      switch (method) {
        case "node_info":
          return baseNodeInfo();
        case "new_invoice":
          return {
            invoice_address: "fibt100ckbmockinvoice",
            invoice: {
              currency: "Fibt",
              amount: "0x2540be400",
              signature: null,
              data: { timestamp: "0x1", payment_hash: SAMPLE_HASH, attrs: [] },
            },
          };
        case "send_payment":
          return {
            payment_hash: SAMPLE_HASH,
            payment_preimage: null,
            status: "Inflight",
            created_at: "0x1",
            last_updated_at: "0x1",
            failed_error: null,
            fee: "0x0",
          };
        case "get_payment":
          return {
            payment_hash: SAMPLE_HASH,
            payment_preimage: null,
            status: "Inflight",
            created_at: "0x1",
            last_updated_at: "0x1",
            failed_error: null,
            fee: "0x0",
          };
        case "get_invoice":
          return {
            invoice_address: "fibt100ckbmockinvoice",
            invoice: {
              currency: "Fibt",
              amount: "0x2540be400",
              signature: null,
              data: { timestamp: "0x1", payment_hash: SAMPLE_HASH, attrs: [] },
            },
            status: "Open",
          };
        default:
          throw new Error(`Unexpected RPC method: ${method}`);
      }
    });

    const result = await executeManagedPayment(
      {
        idempotencyKey: "fare-inflight-001",
        payerUserId: "test-payer",
        recipientUserId: "test-payee",
        purpose: "transport_fare",
        destinationType: "vehicle",
        amount: "10000000000",
        asset: "CKB",
      },
      {
        db: testDb.db,
        payeeClient: client,
        payerClient: client,
        pollAttempts: 2,
        pollDelayMs: 0,
      }
    );

    expect(result.transaction.status).toBe("processing");
    expect(result.transaction.verifiedAt).toBeNull();
    expect(result.transaction.fiberPreimage).toBeNull();
  });

  it("enforces idempotency across 3 duplicate payment attempts", async () => {
    let newInvoiceCalls = 0;
    let sendPaymentCalls = 0;

    const client = createMockClient((method) => {
      switch (method) {
        case "node_info":
          return baseNodeInfo();
        case "new_invoice":
          newInvoiceCalls++;
          return {
            invoice_address: "fibt100ckbmockinvoice",
            invoice: {
              currency: "Fibt",
              amount: "0x2540be400",
              signature: null,
              data: { timestamp: "0x1", payment_hash: SAMPLE_HASH, attrs: [] },
            },
          };
        case "send_payment":
          sendPaymentCalls++;
          return {
            payment_hash: SAMPLE_HASH,
            payment_preimage: SAMPLE_PREIMAGE,
            status: "Success",
            created_at: "0x1",
            last_updated_at: "0x2",
            failed_error: null,
            fee: "0x0",
          };
        case "get_payment":
          return {
            payment_hash: SAMPLE_HASH,
            payment_preimage: SAMPLE_PREIMAGE,
            status: "Success",
            created_at: "0x1",
            last_updated_at: "0x2",
            failed_error: null,
            fee: "0x0",
          };
        case "get_invoice":
          return {
            invoice_address: "fibt100ckbmockinvoice",
            invoice: {
              currency: "Fibt",
              amount: "0x2540be400",
              signature: null,
              data: { timestamp: "0x1", payment_hash: SAMPLE_HASH, attrs: [] },
            },
            status: "Paid",
          };
        default:
          throw new Error(`Unexpected RPC method: ${method}`);
      }
    });

    const input = {
      idempotencyKey: "fare-dup-001",
      payerUserId: "test-payer",
      recipientUserId: "test-payee",
      purpose: "transport_fare" as const,
      destinationType: "vehicle" as const,
      amount: "10000000000",
      asset: "CKB",
    };

    const deps = {
      db: testDb.db,
      payeeClient: client,
      payerClient: client,
      pollAttempts: 1,
      pollDelayMs: 0,
    };

    const r1 = await executeManagedPayment(input, deps);
    const r2 = await executeManagedPayment(input, deps);
    const r3 = await executeManagedPayment(input, deps);

    expect(r1.wasDuplicate).toBe(false);
    expect(r2.wasDuplicate).toBe(true);
    expect(r3.wasDuplicate).toBe(true);
    expect(r2.transaction.id).toBe(r1.transaction.id);
    expect(r3.transaction.id).toBe(r1.transaction.id);
    expect(newInvoiceCalls).toBe(1);
    expect(sendPaymentCalls).toBe(1);
  });

  it("marks transaction failed when no Fiber route/channel is available", async () => {
    const client = createMockClient((method) => {
      switch (method) {
        case "node_info":
          return baseNodeInfo();
        case "new_invoice":
          return {
            invoice_address: "fibt100ckbmockinvoice",
            invoice: {
              currency: "Fibt",
              amount: "0x2540be400",
              signature: null,
              data: { timestamp: "0x1", payment_hash: SAMPLE_HASH, attrs: [] },
            },
          };
        case "send_payment":
          throw new Error("Failed to build route: no path found");
        default:
          throw new Error(`Unexpected RPC method: ${method}`);
      }
    });

    const result = await executeManagedPayment(
      {
        idempotencyKey: "fare-noroute-001",
        payerUserId: "test-payer",
        recipientUserId: "test-payee",
        purpose: "transport_fare",
        destinationType: "vehicle",
        amount: "10000000000",
        asset: "CKB",
      },
      {
        db: testDb.db,
        payeeClient: client,
        payerClient: client,
      }
    );

    expect(result.transaction.status).toBe("failed");
    expect(result.transaction.verifiedAt).toBeNull();
    expect(result.transaction.failureReason).toContain("Unable to reach");
    expect(result.error?.code).toBe("NO_ROUTE_FOUND");
  });

  it("verifies external wallet invoice settlement via get_invoice", async () => {
    let invoicePaid = false;

    const client = createMockClient((method) => {
      switch (method) {
        case "node_info":
          return baseNodeInfo();
        case "new_invoice":
          return {
            invoice_address: "fibt100ckbexternal",
            invoice: {
              currency: "Fibt",
              amount: "0x2540be400",
              signature: null,
              data: { timestamp: "0x1", payment_hash: SAMPLE_HASH, attrs: [] },
            },
          };
        case "get_payment":
          throw new Error("Payment not found");
        case "get_invoice":
          return {
            invoice_address: "fibt100ckbexternal",
            invoice: {
              currency: "Fibt",
              amount: "0x2540be400",
              signature: null,
              data: { timestamp: "0x1", payment_hash: SAMPLE_HASH, attrs: [] },
            },
            status: invoicePaid ? "Paid" : "Open",
          };
        default:
          throw new Error(`Unexpected RPC method: ${method}`);
      }
    });

    const created = await createPaymentInvoice(
      {
        idempotencyKey: "fare-ext-001",
        payerUserId: "test-payer",
        recipientUserId: "test-payee",
        purpose: "transport_fare",
        destinationType: "vehicle",
        amount: "10000000000",
        asset: "CKB",
      },
      { db: testDb.db, payeeClient: client, payerClient: client }
    );

    expect(created.created).toBe(true);
    expect(created.transaction.status).toBe("pending");

    const stillPending = await verifyTransactionWithFiber(
      created.transaction.id,
      { db: testDb.db, payeeClient: client, payerClient: client }
    );
    expect(stillPending.status).toBe("pending");
    expect(stillPending.verifiedAt).toBeNull();

    invoicePaid = true;
    const settled = await verifyTransactionWithFiber(created.transaction.id, {
      db: testDb.db,
      payeeClient: client,
      payerClient: client,
    });
    expect(settled.status).toBe("succeeded");
    expect(settled.verifiedAt).not.toBeNull();
  });

  it("computes exact BigInt wallet balance from verified top-ups, fares, and withdrawals while blocking over-withdrawal", async () => {
    const TOPUP_HASH =
      "0x3333333333333333333333333333333333333333333333333333333333333333";
    const FARE_HASH =
      "0x4444444444444444444444444444444444444444444444444444444444444444";
    const WITHDRAW_OVER_HASH =
      "0x5555555555555555555555555555555555555555555555555555555555555555";
    const WITHDRAW_OK_HASH =
      "0x6666666666666666666666666666666666666666666666666666666666666666";

    let topUpPaid = false;

    const client = createMockClient((method, params) => {
      const arg = (params[0] ?? {}) as Record<string, unknown>;
      switch (method) {
        case "node_info":
          return baseNodeInfo();
        case "new_invoice": {
          const isTopUp = String(arg.description ?? "").includes("top-up");
          return {
            invoice_address: isTopUp ? "fibt500topup" : "fibt100fare",
            invoice: {
              currency: "Fibt",
              amount: String(arg.amount),
              signature: null,
              data: {
                timestamp: "0x1",
                payment_hash: isTopUp ? TOPUP_HASH : FARE_HASH,
                attrs: [],
              },
            },
          };
        }
        case "parse_invoice": {
          const inv = String(arg.invoice ?? "");
          if (inv === "fibt_over_withdraw") {
            // 400.00000001 CKB (1 shannon over 400 CKB)
            return {
              invoice: {
                currency: "Fibt",
                amount: decimalToHexQuantity("40000000001"),
                signature: null,
                data: {
                  timestamp: "0x1",
                  payment_hash: WITHDRAW_OVER_HASH,
                  attrs: [],
                },
              },
            };
          }
          // 150 CKB
          return {
            invoice: {
              currency: "Fibt",
              amount: decimalToHexQuantity("15000000000"),
              signature: null,
              data: {
                timestamp: "0x1",
                payment_hash: WITHDRAW_OK_HASH,
                attrs: [],
              },
            },
          };
        }
        case "send_payment": {
          const inv = String(arg.invoice ?? "");
          const hash = inv === "fibt100fare" ? FARE_HASH : WITHDRAW_OK_HASH;
          return {
            payment_hash: hash,
            payment_preimage: SAMPLE_PREIMAGE,
            status: "Success",
            created_at: "0x1",
            last_updated_at: "0x2",
            failed_error: null,
            fee: "0x0",
          };
        }
        case "get_payment": {
          const hash = String(arg.payment_hash ?? "");
          if (hash === TOPUP_HASH) {
            throw new Error("Payment not found");
          }
          return {
            payment_hash: hash,
            payment_preimage: SAMPLE_PREIMAGE,
            status: "Success",
            created_at: "0x1",
            last_updated_at: "0x2",
            failed_error: null,
            fee: "0x0",
          };
        }
        case "get_invoice": {
          const hash = String(arg.payment_hash ?? "");
          if (hash === TOPUP_HASH) {
            return {
              invoice_address: "fibt500topup",
              invoice: {
                currency: "Fibt",
                amount: decimalToHexQuantity("50000000000"),
                signature: null,
                data: { timestamp: "0x1", payment_hash: TOPUP_HASH, attrs: [] },
              },
              status: topUpPaid ? "Paid" : "Open",
            };
          }
          if (hash === WITHDRAW_OK_HASH) {
            throw new Error("Invoice not found");
          }
          return {
            invoice_address: "fibt100fare",
            invoice: {
              currency: "Fibt",
              amount: decimalToHexQuantity("10000000000"),
              signature: null,
              data: { timestamp: "0x1", payment_hash: FARE_HASH, attrs: [] },
            },
            status: "Paid",
          };
        }
        default:
          throw new Error(`Unexpected RPC method: ${method}`);
      }
    });

    const deps = {
      db: testDb.db,
      payeeClient: client,
      payerClient: client,
      pollAttempts: 1,
      pollDelayMs: 0,
    };

    // 1. Create pending 500 CKB top-up — must NOT credit balance before settlement
    const topUp = await createPaymentInvoice(
      {
        idempotencyKey: "wallet-topup-001",
        payerUserId: "test-payer",
        recipientUserId: "test-payer",
        purpose: "wallet_topup",
        destinationType: "user_wallet",
        amount: "50000000000",
        asset: "CKB",
        description: "FareFlow wallet top-up",
      },
      deps
    );

    const beforeSettle = await getUserWalletBalanceSummary(
      { userId: "test-payer", asset: "CKB" },
      testDb.db
    );
    expect(beforeSettle.availableFormatted).toBe("0");
    expect(beforeSettle.pendingTopUpCount).toBe(1);

    // 2. Settle top-up via Fiber get_invoice -> balance becomes 500 CKB
    topUpPaid = true;
    await verifyTransactionWithFiber(topUp.transaction.id, deps);

    const afterTopUp = await getUserWalletBalanceSummary(
      { userId: "test-payer", asset: "CKB" },
      testDb.db
    );
    expect(afterTopUp.availableFormatted).toBe("500");
    expect(afterTopUp.pendingTopUpCount).toBe(0);

    // 3. Pay 100 CKB fare -> passenger balance 400 CKB, driver balance 100 CKB
    await executeManagedPayment(
      {
        idempotencyKey: "wallet-fare-001",
        payerUserId: "test-payer",
        recipientUserId: "test-payee",
        purpose: "transport_fare",
        destinationType: "vehicle",
        amount: "10000000000",
        asset: "CKB",
      },
      deps
    );

    const afterFare = await getUserWalletBalanceSummary(
      { userId: "test-payer", asset: "CKB" },
      testDb.db
    );
    const driverBal = await getUserWalletBalanceSummary(
      { userId: "test-payee", asset: "CKB" },
      testDb.db
    );
    expect(afterFare.availableFormatted).toBe("400");
    expect(driverBal.availableFormatted).toBe("100");

    // 4. Reject withdrawal 1 shannon over 400 CKB available balance
    let overWithdrawRejected = false;
    try {
      await executeWalletWithdrawal(
        {
          idempotencyKey: "wallet-wd-over",
          userId: "test-payer",
          invoice: "fibt_over_withdraw",
          asset: "CKB",
        },
        deps
      );
    } catch (err) {
      overWithdrawRejected = true;
      expect(err instanceof FiberServiceError).toBe(true);
      expect((err as FiberServiceError).userMessage).toContain(
        "Insufficient wallet balance"
      );
    }
    expect(overWithdrawRejected).toBe(true);

    // 5. Execute valid 150 CKB withdrawal -> balance becomes 250 CKB
    const wd = await executeWalletWithdrawal(
      {
        idempotencyKey: "wallet-wd-ok",
        userId: "test-payer",
        invoice: "fibt_150_withdraw",
        asset: "CKB",
      },
      deps
    );
    expect(wd.transaction.status).toBe("succeeded");

    const afterWithdraw = await getUserWalletBalanceSummary(
      { userId: "test-payer", asset: "CKB" },
      testDb.db
    );
    expect(afterWithdraw.availableFormatted).toBe("250");
  });
});

describe("Phase C NGN xUDT, Molecule script verification, and readiness", () => {
  const NGN_SCRIPT = {
    code_hash:
      "0x25c29dc317811a6f6f3985a7a9ebc4838bd388d19d0feeecf0bcd60f6c0975bb" as const,
    hash_type: "type" as const,
    args: "0x1a8e233a37c73be1f28009ab6a6f71abd7cec8ff3ec2a968446c37767968c209" as const,
  };
  const RUSD_SCRIPT = {
    code_hash:
      "0x1142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a" as const,
    hash_type: "type" as const,
    args: "0x878fcc6f1f08d48e87bb1c3b3d5083f23f8a39c5d5c764f253b55b998526439b" as const,
  };

  let testDb: Awaited<ReturnType<typeof createTestDb>>;

  beforeEach(async () => {
    testDb = await createTestDb();
  });

  it("encodes CkbScript into canonical Molecule bytes matching live Fiber v0.10.1 output and extracts udt_script", () => {
    const encodedRusd = encodeCkbScriptMolecule(RUSD_SCRIPT);
    expect(encodedRusd).toBe(
      "0x550000001000000030000000310000001142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a0120000000878fcc6f1f08d48e87bb1c3b3d5083f23f8a39c5d5c764f253b55b998526439b"
    );

    const extracted = extractInvoiceUdtScriptHex({
      currency: "Fibt",
      amount: "0x5f5e100",
      signature: null,
      data: {
        timestamp: "0x1",
        payment_hash: SAMPLE_HASH,
        attrs: [{ description: "test" }, { udt_script: encodedRusd }],
      },
    });
    expect(extracted).toBe(encodedRusd);

    const nativeCkb = extractInvoiceUdtScriptHex({
      currency: "Fibt",
      amount: "0x5f5e100",
      signature: null,
      data: {
        timestamp: "0x1",
        payment_hash: SAMPLE_HASH,
        attrs: [{ description: "native ckb" }],
      },
    });
    expect(nativeCkb).toBeNull();
  });

  it("formats and parses NGN currency amounts with grouping and kobo decimal validation", () => {
    expect(formatCurrencyDisplay("20000000000", "NGN")).toBe("₦200");
    expect(formatCurrencyDisplay("125050000000", "NGN")).toBe("₦1,250.50");
    expect(formatCurrencyDisplay("200000000000", "NGN", { includeCode: true })).toBe(
      "₦2,000 NGN"
    );
    expect(formatCurrencyDisplay("10000000000", "CKB")).toBe("100 CKB");

    expect(parseCurrencyInputToSmallest("₦1,250.50", "NGN")).toBe("125050000000");
    expect(parseCurrencyInputToSmallest("200", "NGN")).toBe("20000000000");
    expect(() => parseCurrencyInputToSmallest("10.123", "NGN")).toThrow();
  });

  it("attaches NGN udt_type_script automatically on createPaymentInvoice and enforces Molecule UDT match on withdrawals", async () => {
    const ngnMolecule = encodeCkbScriptMolecule(NGN_SCRIPT);
    const rusdMolecule = encodeCkbScriptMolecule(RUSD_SCRIPT);
    let capturedNewInvoiceParams: Record<string, unknown> | null = null;

    const client = createMockClient((method, params) => {
      const arg = (params[0] ?? {}) as Record<string, unknown>;
      switch (method) {
        case "node_info":
          return {
            ...baseNodeInfo(),
            udt_cfg_infos: [
              { name: "RUSD", script: RUSD_SCRIPT, cell_deps: [] },
              { name: "NGN", script: NGN_SCRIPT, cell_deps: [] },
            ],
          };
        case "new_invoice":
          capturedNewInvoiceParams = arg;
          return {
            invoice_address: "fibt_ngn_topup",
            invoice: {
              currency: "Fibt",
              amount: String(arg.amount),
              signature: null,
              data: {
                timestamp: "0x1",
                payment_hash:
                  "0x7777777777777777777777777777777777777777777777777777777777777777",
                attrs: [{ udt_script: ngnMolecule }],
              },
            },
          };
        case "parse_invoice": {
          const inv = String(arg.invoice ?? "");
          if (inv === "fibt_native_ckb_inv") {
            return {
              invoice: {
                currency: "Fibt",
                amount: decimalToHexQuantity("10000000000"),
                signature: null,
                data: {
                  timestamp: "0x1",
                  payment_hash:
                    "0x8888888888888888888888888888888888888888888888888888888888888888",
                  attrs: [{ description: "native ckb" }],
                },
              },
            };
          }
          if (inv === "fibt_rusd_inv") {
            return {
              invoice: {
                currency: "Fibt",
                amount: decimalToHexQuantity("10000000000"),
                signature: null,
                data: {
                  timestamp: "0x1",
                  payment_hash:
                    "0x9999999999999999999999999999999999999999999999999999999999999999",
                  attrs: [{ udt_script: rusdMolecule }],
                },
              },
            };
          }
          return {
            invoice: {
              currency: "Fibt",
              amount: decimalToHexQuantity("15000000000"), // 150 NGN
              signature: null,
              data: {
                timestamp: "0x1",
                payment_hash:
                  "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
                attrs: [{ udt_script: ngnMolecule }],
              },
            },
          };
        }
        case "send_payment":
          return {
            payment_hash:
              "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
            payment_preimage: SAMPLE_PREIMAGE,
            status: "Success",
            created_at: "0x1",
            last_updated_at: "0x2",
            failed_error: null,
            fee: "0x0",
          };
        case "get_payment":
          return {
            payment_hash: String(arg.payment_hash),
            payment_preimage: SAMPLE_PREIMAGE,
            status: "Success",
            created_at: "0x1",
            last_updated_at: "0x2",
            failed_error: null,
            fee: "0x0",
          };
        case "get_invoice":
          return {
            invoice_address: "fibt_ngn_topup",
            invoice: {
              currency: "Fibt",
              amount: decimalToHexQuantity("50000000000"),
              signature: null,
              data: {
                timestamp: "0x1",
                payment_hash: String(arg.payment_hash),
                attrs: [{ udt_script: ngnMolecule }],
              },
            },
            status: "Paid",
          };
        default:
          throw new Error(`Unexpected RPC method: ${method}`);
      }
    });

    const deps = {
      db: testDb.db,
      payeeClient: client,
      payerClient: client,
      pollAttempts: 1,
      pollDelayMs: 0,
    };

    // 1. Top up 500 NGN (default asset) -> injects udt_type_script automatically
    const topUp = await createPaymentInvoice(
      {
        idempotencyKey: "ngn-topup-001",
        payerUserId: "test-payer",
        recipientUserId: "test-payer",
        purpose: "wallet_topup",
        destinationType: "user_wallet",
        amount: "50000000000",
      },
      deps
    );
    expect(topUp.transaction.asset).toBe("NGN");
    expect((capturedNewInvoiceParams as { udt_type_script?: unknown } | null)?.udt_type_script).toEqual(NGN_SCRIPT);
    await verifyTransactionWithFiber(topUp.transaction.id, deps);

    // 2. Reject native CKB invoice when withdrawing NGN
    let rejectedCkb = false;
    try {
      await executeWalletWithdrawal(
        {
          idempotencyKey: "ngn-wd-ckb-mismatch",
          userId: "test-payer",
          invoice: "fibt_native_ckb_inv",
          asset: "NGN",
        },
        deps
      );
    } catch (err) {
      rejectedCkb =
        err instanceof FiberServiceError && err.code === "INVALID_INVOICE";
    }
    expect(rejectedCkb).toBe(true);

    // 3. Reject wrong-UDT (RUSD) invoice when withdrawing NGN
    let rejectedRusd = false;
    try {
      await executeWalletWithdrawal(
        {
          idempotencyKey: "ngn-wd-rusd-mismatch",
          userId: "test-payer",
          invoice: "fibt_rusd_inv",
          asset: "NGN",
        },
        deps
      );
    } catch (err) {
      rejectedRusd =
        err instanceof FiberServiceError && err.code === "INVALID_INVOICE";
    }
    expect(rejectedRusd).toBe(true);

    // 4. Succeed with valid NGN Molecule udt_script invoice
    const okWd = await executeWalletWithdrawal(
      {
        idempotencyKey: "ngn-wd-valid",
        userId: "test-payer",
        invoice: "fibt_ngn_inv",
        asset: "NGN",
      },
      deps
    );
    expect(okWd.transaction.status).toBe("succeeded");
    expect(okWd.transaction.asset).toBe("NGN");
  });

  it("computes NGN UDT channel liquidity in checkFiberReadiness and flags missing whitelist", async () => {
    const payeeClient = createMockClient((method) => {
      switch (method) {
        case "node_info":
          return {
            ...baseNodeInfo(),
            pubkey: TEST_PUBKEY,
            udt_cfg_infos: [{ name: "NGN", script: NGN_SCRIPT, cell_deps: [] }],
          };
        case "list_peers":
          return { peers: [{ pubkey: "03peer", address: "/ip4/127.0.0.1/tcp/8230" }] };
        case "list_channels":
          return {
            channels: [
              {
                channel_id: SAMPLE_HASH,
                is_public: true,
                is_acceptor: true,
                is_one_way: false,
                channel_outpoint: "0x01",
                pubkey: "03peer",
                funding_udt_type_script: NGN_SCRIPT,
                state: "ChannelReady",
                local_balance: decimalToHexQuantity("250000000000"), // 2,500 NGN
                offered_tlc_balance: "0x0",
                remote_balance: decimalToHexQuantity("175000000000"), // 1,750 NGN
                received_tlc_balance: "0x0",
                pending_tlcs: [],
                latest_commitment_transaction_hash: null,
                created_at: "0x1",
                enabled: true,
                tlc_expiry_delta: "0xdbba00",
                tlc_fee_proportional_millionths: "0x3e8",
                shutdown_transaction_hash: null,
                failure_detail: null,
              },
            ],
          };
        default:
          throw new Error(`Unexpected RPC method: ${method}`);
      }
    });

    const readiness = await checkFiberReadiness({
      payeeClient,
      payerClient: payeeClient,
      defaultAsset: "NGN",
    });
    expect(readiness.defaultAsset).toBe("NGN");
    expect(readiness.assetWhitelistedOnPayee).toBe(true);
    expect(readiness.totalLocalAssetFormatted).toBe("2500");
    expect(readiness.totalRemoteAssetFormatted).toBe("1750");
    expect(readiness.canCreateInvoices).toBe(true);

    const missingWhitelistClient = createMockClient((method) => {
      switch (method) {
        case "node_info":
          return { ...baseNodeInfo(), udt_cfg_infos: [] };
        case "list_peers":
          return { peers: [] };
        case "list_channels":
          return { channels: [] };
        default:
          throw new Error(`Unexpected RPC method: ${method}`);
      }
    });

    const missing = await checkFiberReadiness({
      payeeClient: missingWhitelistClient,
      payerClient: missingWhitelistClient,
      defaultAsset: "NGN",
    });
    expect(missing.assetWhitelistedOnPayee).toBe(false);
    expect(missing.canCreateInvoices).toBe(false);
    expect(missing.actionRequired).toContain("udt_whitelist");
  });
});
