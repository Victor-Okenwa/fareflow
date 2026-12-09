import { FiberServiceError } from "./errors";
import type {
  FiberChannelState,
  FiberChannelStateName,
  FiberCurrency,
  Hash256,
  HexQuantity,
} from "./types";

const CKB_TESTNET_CHAIN_HASH =
  "0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606";
const CKB_MAINNET_CHAIN_HASH =
  "0x92b197aa1fba0f63633922c61c92375c9c074a93e85963554f5499fe1450d0e5";

const DECIMAL_INT_REGEX = /^\d+$/;
const HEX_QUANTITY_REGEX = /^0x[0-9a-fA-F]+$/;
const HASH256_REGEX = /^(?:0x)?([0-9a-fA-F]{64})$/;

/**
 * Convert a non-negative base-10 integer string or bigint into a Fiber `0x`-prefixed hex string.
 */
export function decimalToHexQuantity(value: string | bigint): HexQuantity {
  let parsed: bigint;
  if (typeof value === "bigint") {
    parsed = value;
  } else {
    const trimmed = value.trim();
    if (!DECIMAL_INT_REGEX.test(trimmed)) {
      throw new FiberServiceError(
        "INVALID_AMOUNT",
        `Invalid non-negative integer amount: "${value}"`,
        "Please enter a valid whole-unit amount."
      );
    }
    parsed = BigInt(trimmed);
  }

  if (parsed < 0n) {
    throw new FiberServiceError(
      "INVALID_AMOUNT",
      `Amount cannot be negative: ${parsed.toString()}`,
      "Payment amount cannot be negative."
    );
  }

  return `0x${parsed.toString(16)}`;
}

/**
 * Convert a `0x`-prefixed Fiber hex quantity string into a base-10 integer string.
 */
export function hexQuantityToDecimal(hex: string): string {
  return hexToBigInt(hex).toString(10);
}

export function hexToBigInt(hex: string): bigint {
  if (!HEX_QUANTITY_REGEX.test(hex)) {
    throw new FiberServiceError(
      "RPC_ERROR",
      `Invalid hex quantity from Fiber RPC: "${hex}"`,
      "Received an unexpected numeric value from the payment node."
    );
  }
  return BigInt(hex);
}

export function hexToNumber(hex: string): number {
  return Number(hexToBigInt(hex));
}

/**
 * Normalize a 32-byte hash (with or without `0x`) to lowercase `0x`-prefixed Hash256.
 */
export function normalizeHash256(hash: string): Hash256 {
  const match = HASH256_REGEX.exec(hash.trim());
  if (!match) {
    throw new FiberServiceError(
      "RPC_ERROR",
      `Invalid 32-byte hash: "${hash}"`,
      "Invalid payment reference format."
    );
  }
  return `0x${match[1].toLowerCase()}`;
}

export function getChannelStateName(
  state: FiberChannelState
): FiberChannelStateName {
  return typeof state === "string" ? state : state.state_name;
}

export function inferCurrencyFromChainHash(chainHash: string): FiberCurrency {
  const normalized = chainHash.trim().toLowerCase();
  if (normalized === CKB_TESTNET_CHAIN_HASH) return "Fibt";
  if (normalized === CKB_MAINNET_CHAIN_HASH) return "Fibb";
  return "Fibd";
}

/**
 * Format a smallest-unit decimal integer string (e.g. shannons) into human-readable units
 * using exact BigInt arithmetic without floating-point rounding.
 */
export function formatSmallestUnit(decimalStr: string, decimals = 8): string {
  const trimmed = decimalStr.trim();
  if (!DECIMAL_INT_REGEX.test(trimmed)) {
    throw new FiberServiceError(
      "INVALID_AMOUNT",
      `Invalid smallest-unit decimal string: "${decimalStr}"`,
      "Invalid amount format."
    );
  }

  const raw = BigInt(trimmed);
  if (decimals <= 0) return raw.toString(10);

  const scale = 10n ** BigInt(decimals);
  const whole = raw / scale;
  const fraction = raw % scale;

  if (fraction === 0n) {
    return whole.toString(10);
  }

  const paddedFraction = fraction
    .toString(10)
    .padStart(decimals, "0")
    .replace(/0+$/, "");

  return `${whole.toString(10)}.${paddedFraction}`;
}

const DISPLAY_AMOUNT_REGEX = /^\d+(?:\.\d+)?$/;

/**
 * Parse a human-readable positive decimal amount (e.g. "100" or "25.5" CKB)
 * into an exact smallest-unit integer string using BigInt math.
 */
export function parseDisplayUnitToSmallest(
  displayValue: string,
  decimals = 8
): string {
  const trimmed = displayValue.trim();
  if (!DISPLAY_AMOUNT_REGEX.test(trimmed)) {
    throw new FiberServiceError(
      "INVALID_AMOUNT",
      `Invalid display amount: "${displayValue}"`,
      "Please enter a valid positive fare amount."
    );
  }

  const [wholePart, fracPart = ""] = trimmed.split(".");
  if (fracPart.length > decimals) {
    throw new FiberServiceError(
      "INVALID_AMOUNT",
      `Amount "${displayValue}" exceeds maximum ${decimals} decimal places`,
      `Amount supports up to ${decimals} decimal places.`
    );
  }

  const scale = 10n ** BigInt(decimals);
  const whole = BigInt(wholePart) * scale;
  const paddedFrac = fracPart.padEnd(decimals, "0");
  const frac = paddedFrac ? BigInt(paddedFrac) : 0n;
  const total = whole + frac;

  if (total <= 0n) {
    throw new FiberServiceError(
      "INVALID_AMOUNT",
      `Amount must be greater than zero, got "${displayValue}"`,
      "Payment amount must be greater than zero."
    );
  }

  return total.toString(10);
}
