import { createClient } from "@libsql/client";
import { beforeEach, describe, expect, it } from "bun:test";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import * as schema from "@/lib/db/schema";
import { users } from "@/lib/db/schema";
import {
  createPaymentInvoice,
  executeManagedPayment,
  verifyTransactionWithFiber,
} from "@/features/payments";
import {
  decimalToHexQuantity,
  FiberRpcClient,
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
});
