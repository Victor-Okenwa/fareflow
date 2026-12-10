import { FiberServiceError } from "@/lib/fiber/errors";
import {
  formatSmallestUnit,
  parseDisplayUnitToSmallest,
} from "@/lib/fiber/hex";

export const DEFAULT_ASSET = "NGN" as const;

export interface AssetDisplayMeta {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
  maxInputDecimals: number;
}

export const ASSET_METADATA: Record<string, AssetDisplayMeta> = {
  NGN: {
    code: "NGN",
    name: "Nigerian Naira",
    symbol: "₦",
    decimals: 8,
    maxInputDecimals: 2,
  },
  CKB: {
    code: "CKB",
    name: "Nervos CKB",
    symbol: "",
    decimals: 8,
    maxInputDecimals: 8,
  },
  RUSD: {
    code: "RUSD",
    name: "RUSD Stablecoin",
    symbol: "$",
    decimals: 8,
    maxInputDecimals: 2,
  },
};

export function getAssetMetadata(asset?: string | null): AssetDisplayMeta {
  const normalized = (asset ?? DEFAULT_ASSET).trim().toUpperCase();
  const code = normalized || DEFAULT_ASSET;
  const known = ASSET_METADATA[code];
  if (known) return known;

  return {
    code,
    name: code,
    symbol: "",
    decimals: 8,
    maxInputDecimals: 8,
  };
}

function addThousandsSeparators(integerStr: string): string {
  return integerStr.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function formatCurrencyDisplay(
  smallestUnitStr: string,
  asset: string = DEFAULT_ASSET,
  options?: { includeCode?: boolean; useGrouping?: boolean }
): string {
  const meta = getAssetMetadata(asset);
  const rawFormatted = formatSmallestUnit(smallestUnitStr, meta.decimals);
  const [intPart, fracPart] = rawFormatted.split(".");

  const groupedInt =
    options?.useGrouping === false ? intPart : addThousandsSeparators(intPart);

  let numberStr = groupedInt;
  if (fracPart !== undefined) {
    const paddedFrac =
      meta.maxInputDecimals === 2 && fracPart.length === 1
        ? `${fracPart}0`
        : fracPart;
    numberStr = `${groupedInt}.${paddedFrac}`;
  }

  if (meta.symbol) {
    return options?.includeCode
      ? `${meta.symbol}${numberStr} ${meta.code}`
      : `${meta.symbol}${numberStr}`;
  }

  return `${numberStr} ${meta.code}`;
}

export function parseCurrencyInputToSmallest(
  displayValue: string,
  asset: string = DEFAULT_ASSET
): string {
  const meta = getAssetMetadata(asset);
  let cleaned = displayValue.trim();

  if (meta.symbol && cleaned.startsWith(meta.symbol)) {
    cleaned = cleaned.slice(meta.symbol.length).trim();
  }
  cleaned = cleaned.replace(/^[₦$]\s*/, "").replace(/,/g, "");

  const dotIdx = cleaned.indexOf(".");
  if (dotIdx !== -1) {
    const frac = cleaned.slice(dotIdx + 1);
    if (/^\d+$/.test(frac) && frac.length > meta.maxInputDecimals) {
      throw new FiberServiceError(
        "INVALID_AMOUNT",
        `Amount "${displayValue}" exceeds ${meta.maxInputDecimals} decimal places for ${meta.code}`,
        meta.maxInputDecimals === 2
          ? `${meta.code} amounts support up to 2 decimal places (kobo).`
          : `${meta.code} supports up to ${meta.maxInputDecimals} decimal places.`
      );
    }
  }

  return parseDisplayUnitToSmallest(cleaned, meta.decimals);
}
