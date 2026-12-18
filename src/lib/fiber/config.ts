import { FiberServiceError } from "./errors";
import type { FiberCurrency } from "./types";

export interface FiberNodeEndpointConfig {
  rpcUrl: string;
  authToken?: string;
  timeoutMs: number;
}

export interface FiberConfig {
  payee: FiberNodeEndpointConfig;
  payer: FiberNodeEndpointConfig;
  currency: FiberCurrency;
  defaultAsset: string;
  isDualNode: boolean;
}

const VALID_CURRENCIES: readonly FiberCurrency[] = ["Fibt", "Fibb", "Fibd"];

function assertServerRuntime(): void {
  if (typeof window !== "undefined") {
    throw new FiberServiceError(
      "BROWSER_FORBIDDEN",
      "Fiber RPC configuration cannot be accessed in browser code.",
      "Payment service is only available on the server."
    );
  }
}

function parseCurrency(raw: string | undefined): FiberCurrency {
  if (raw && (VALID_CURRENCIES as readonly string[]).includes(raw)) {
    return raw as FiberCurrency;
  }
  return "Fibt";
}

function parseTimeoutMs(raw: string | undefined): number {
  const parsed = Number(raw);
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed;
  }
  return 15_000;
}

export function isFiberDemoMode(): boolean {
  const flag = process.env.FIBER_DEMO_MODE?.trim().toLowerCase();
  if (flag === "true" || flag === "1" || flag === "yes") {
    return true;
  }
  if (flag === "false" || flag === "0" || flag === "no") {
    return false;
  }
  // Auto-enable demo mode on Vercel if no remote Fiber RPC URL is configured.
  const isVercel = Boolean(process.env.VERCEL);
  const rpcUrl = process.env.FIBER_RPC_URL?.trim();
  return isVercel && (!rpcUrl || rpcUrl.includes("localhost") || rpcUrl.includes("127.0.0.1"));
}

export function getFiberConfig(): FiberConfig {
  assertServerRuntime();

  const timeoutMs = parseTimeoutMs(process.env.FIBER_RPC_TIMEOUT_MS);
  const payeeUrl = (process.env.FIBER_RPC_URL || "http://localhost:8227").trim();
  const payeeToken = process.env.FIBER_RPC_AUTH_TOKEN?.trim() || undefined;

  const payerUrlRaw = process.env.FIBER_PAYER_RPC_URL?.trim();
  const payerUrl = payerUrlRaw || payeeUrl;
  const payerToken = payerUrlRaw
    ? process.env.FIBER_PAYER_RPC_AUTH_TOKEN?.trim() || undefined
    : payeeToken;

  const defaultAsset =
    process.env.FIBER_DEFAULT_ASSET?.trim().toUpperCase() || "NGN";

  return {
    payee: {
      rpcUrl: payeeUrl,
      authToken: payeeToken,
      timeoutMs,
    },
    payer: {
      rpcUrl: payerUrl,
      authToken: payerToken,
      timeoutMs,
    },
    currency: parseCurrency(process.env.FIBER_CURRENCY?.trim()),
    defaultAsset,
    isDualNode: Boolean(payerUrlRaw && payerUrlRaw !== payeeUrl),
  };
}
