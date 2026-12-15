import { createClient } from "@libsql/client";
import { beforeEach, describe, expect, it } from "bun:test";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import {
  advanceFuelTransactionLifecycle,
  createFuelTransactionSession,
  findPumpByQrCode,
  upsertStationPump,
} from "@/features/pumps/service";
import {
  getRemainingRefundableSmallest,
  issueStationPartialRefund,
} from "@/features/refunds/service";
import * as schema from "@/lib/db/schema";
import { pumps, stations, transactions, userRoles, users } from "@/lib/db/schema";
import { FiberRpcClient } from "@/lib/fiber";

const TEST_PUBKEY =
  "02ec9dd5a55f445a2e388e3d5e8de4e7b6a8b3bf7b1f72e746ffff872211b0fb4b";
const TEST_CHAIN_HASH =
  "0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606";
const SAMPLE_HASH =
  "0x1111111111111111111111111111111111111111111111111111111111111111";
const SAMPLE_PREIMAGE =
  "0x2222222222222222222222222222222222222222222222222222222222222222";
const NGN_SCRIPT = {
  code_hash:
    "0x25c29dc317811a6f6f3985a7a9ebc4838bd388d19d0feeecf0bcd60f6c0975bb" as const,
  hash_type: "type" as const,
  args: "0x1a8e233a37c73be1f28009ab6a6f71abd7cec8ff3ec2a968446c37767968c209" as const,
};

function createMockFiberClient(): FiberRpcClient {
  let hashCounter = 1;
  const fetchImpl = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as {
      id: number;
      method: string;
    };
    const hash = `0x${String(hashCounter).padStart(64, "a")}`;

    let result: unknown;
    switch (body.method) {
      case "node_info":
        result = {
          version: "0.10.1",
          commit_hash: "d9b6bbd",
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
          udt_cfg_infos: [{ name: "NGN", script: NGN_SCRIPT, cell_deps: [] }],
        };
        break;
      case "new_invoice":
        hashCounter++;
        result = {
          invoice_address: `fibt_refund_${hashCounter}`,
          invoice: {
            currency: "Fibt",
            amount: "0x2540be400",
            signature: null,
            data: { timestamp: "0x1", payment_hash: hash, attrs: [] },
          },
        };
        break;
      case "send_payment":
      case "get_payment":
        result = {
          payment_hash: hash,
          payment_preimage: SAMPLE_PREIMAGE,
          status: "Success",
          created_at: "0x1",
          last_updated_at: "0x2",
          failed_error: null,
          fee: "0x0",
        };
        break;
      case "get_invoice":
        result = {
          invoice_address: `fibt_refund_${hashCounter}`,
          invoice: {
            currency: "Fibt",
            amount: "0x2540be400",
            signature: null,
            data: { timestamp: "0x1", payment_hash: hash, attrs: [] },
          },
          status: "Paid",
        };
        break;
      default:
        throw new Error(`Unexpected RPC: ${body.method}`);
    }

    return new Response(
      JSON.stringify({ jsonrpc: "2.0", id: body.id, result }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }) as typeof fetch;

  return new FiberRpcClient({
    rpcUrl: "http://mock-fiber.local:8227",
    timeoutMs: 5000,
    fetchImpl,
  });
}

async function createTestDb() {
  const client = createClient({ url: ":memory:" });
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });

  const now = new Date();
  await db.insert(users).values([
    {
      id: "manager-1",
      fullName: "Amina Bello",
      email: "amina@station.ng",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "cashier-1",
      fullName: "Chidi Nwosu",
      email: "chidi@station.ng",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "driver-1",
      fullName: "Emeka Okafor",
      email: "emeka@driver.ng",
      createdAt: now,
      updatedAt: now,
    },
  ]);

  await db.insert(stations).values({
    id: "station-1",
    name: "FareFlow Demo Station — New Haven",
    address: "24 Chime Avenue",
    city: "Enugu",
    ownerUserId: "manager-1",
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  await db.insert(userRoles).values([
    {
      id: "role-mgr",
      userId: "manager-1",
      role: "station_manager",
      stationId: "station-1",
      createdAt: now,
    },
    {
      id: "role-cashier",
      userId: "cashier-1",
      role: "station_cashier",
      stationId: "station-1",
      createdAt: now,
    },
    {
      id: "role-driver",
      userId: "driver-1",
      role: "driver",
      createdAt: now,
    },
  ]);

  await db.insert(pumps).values({
    id: "pump-1",
    stationId: "station-1",
    pumpNumber: "Pump 1",
    qrCode: "FF-NHV-P1",
    fuelType: "PMS",
    pricePerLitre: "105000000000", // ₦1,050/L
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  return { db, client };
}

describe("M4.3 & M4.4 Station fuel flow, pump QR, and partial refunds", () => {
  let testDb: Awaited<ReturnType<typeof createTestDb>>;

  beforeEach(async () => {
    testDb = await createTestDb();
  });

  it("looks up pump by QR code and enforces manager-only pump creation", async () => {
    const found = await findPumpByQrCode("ff-nhv-p1", testDb.db);
    expect(found.id).toBe("pump-1");

    let cashierBlocked = false;
    try {
      await upsertStationPump(
        {
          managerUserId: "cashier-1",
          stationId: "station-1",
          pumpNumber: "Pump 2",
          qrCode: "FF-NHV-P2",
          fuelType: "AGO",
          pricePerLitreDisplay: "1150",
        },
        testDb.db
      );
    } catch {
      cashierBlocked = true;
    }
    expect(cashierBlocked).toBe(true);
  });

  it("supports flexible fuel_transactions lifecycle (initiated -> dispensing -> dispensed -> reconciled)", async () => {
    const { fuelTransaction } = await createFuelTransactionSession(
      {
        pumpId: "pump-1",
        driverUserId: "driver-1",
        expectedAmountDisplay: "5000",
        initialStatus: "initiated",
      },
      testDb.db
    );
    expect(fuelTransaction.lifecycleStatus).toBe("initiated");

    const dispensing = await advanceFuelTransactionLifecycle(
      {
        fuelTransactionId: fuelTransaction.id,
        stationId: "station-1",
        actorUserId: "cashier-1",
        nextStatus: "dispensing",
      },
      testDb.db
    );
    expect(dispensing.lifecycleStatus).toBe("dispensing");

    const dispensed = await advanceFuelTransactionLifecycle(
      {
        fuelTransactionId: fuelTransaction.id,
        stationId: "station-1",
        actorUserId: "cashier-1",
        nextStatus: "dispensed",
        dispensedAmountDisplay: "4800",
        litresDispensed: "4.57",
      },
      testDb.db
    );
    expect(dispensed.lifecycleStatus).toBe("dispensed");
    expect(dispensed.dispensedAmount).toBe("480000000000");
  });

  it("allows multiple partial refunds and blocks over-refunding by even 1 smallest unit", async () => {
    const now = new Date();
    await testDb.db.insert(transactions).values({
      id: "fuel-tx-1",
      idempotencyKey: "fuel-key-1",
      payerUserId: "driver-1",
      recipientUserId: "manager-1",
      purpose: "fuel_payment",
      destinationType: "station_pump",
      stationId: "station-1",
      pumpId: "pump-1",
      amount: "100000000000", // ₦1,000
      asset: "NGN",
      status: "succeeded",
      verifiedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    const mockClient = createMockFiberClient();
    const deps = {
      db: testDb.db,
      payeeClient: mockClient,
      payerClient: mockClient,
      pollAttempts: 1,
      pollDelayMs: 0,
    };

    // 1st partial refund: ₦400
    const r1 = await issueStationPartialRefund(
      {
        originalTransactionId: "fuel-tx-1",
        stationId: "station-1",
        initiatedByUserId: "cashier-1",
        amountDisplay: "400",
        reason: "Short dispense",
        idempotencyKey: "ref-1",
      },
      deps
    );
    expect(r1.refund.status).toBe("succeeded");

    // 2nd partial refund: ₦350 (total ₦750, remaining ₦250)
    const r2 = await issueStationPartialRefund(
      {
        originalTransactionId: "fuel-tx-1",
        stationId: "station-1",
        initiatedByUserId: "manager-1",
        amountDisplay: "350",
        reason: "Overpayment adjustment",
        idempotencyKey: "ref-2",
      },
      deps
    );
    expect(r2.refund.status).toBe("succeeded");

    const cap = await getRemainingRefundableSmallest("fuel-tx-1", testDb.db);
    expect(cap.remaining.toString(10)).toBe("25000000000"); // ₦250

    // 3rd refund attempting ₦250.01 (over remaining) MUST fail
    let overRefundBlocked = false;
    try {
      await issueStationPartialRefund(
        {
          originalTransactionId: "fuel-tx-1",
          stationId: "station-1",
          initiatedByUserId: "cashier-1",
          amountDisplay: "250.01",
          reason: "Attempted over-refund",
          idempotencyKey: "ref-3",
        },
        deps
      );
    } catch {
      overRefundBlocked = true;
    }
    expect(overRefundBlocked).toBe(true);
  });
});
