import { FiberServiceError } from "./errors";
import type { CkbInvoice, CkbScript, HexQuantity } from "./types";

const HASH_TYPE_BYTES: Record<CkbScript["hash_type"], number> = {
  data: 0x00,
  type: 0x01,
  data1: 0x02,
  data2: 0x04,
};

const CODE_HASH_HEX_REGEX = /^(?:0x)?([0-9a-fA-F]{64})$/;
const HEX_BYTES_REGEX = /^(?:0x)?([0-9a-fA-F]*)$/;

function writeUint32LE(target: Uint8Array, offset: number, value: number): void {
  target[offset] = value & 0xff;
  target[offset + 1] = (value >>> 8) & 0xff;
  target[offset + 2] = (value >>> 16) & 0xff;
  target[offset + 3] = (value >>> 24) & 0xff;
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = Number.parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) {
    out += b.toString(16).padStart(2, "0");
  }
  return out;
}

/**
 * Encodes a CKB `Script` into canonical Molecule table bytes (`0x...`), matching
 * the `udt_script` attribute returned by Fiber `v0.10.1` `parse_invoice`.
 */
export function encodeCkbScriptMolecule(script: CkbScript): HexQuantity {
  const codeHashMatch = CODE_HASH_HEX_REGEX.exec(script.code_hash.trim());
  if (!codeHashMatch) {
    throw new FiberServiceError(
      "RPC_ERROR",
      `Invalid CkbScript code_hash: "${script.code_hash}"`,
      "Invalid token script configuration."
    );
  }

  const hashTypeByte = HASH_TYPE_BYTES[script.hash_type];
  if (hashTypeByte === undefined) {
    throw new FiberServiceError(
      "RPC_ERROR",
      `Unsupported CkbScript hash_type: "${String(script.hash_type)}"`,
      "Invalid token script configuration."
    );
  }

  const argsMatch = HEX_BYTES_REGEX.exec(script.args.trim());
  if (!argsMatch || argsMatch[1].length % 2 !== 0) {
    throw new FiberServiceError(
      "RPC_ERROR",
      `Invalid CkbScript args hex: "${script.args}"`,
      "Invalid token script configuration."
    );
  }

  const codeHashBytes = hexToBytes(codeHashMatch[1]);
  const argsBytes = hexToBytes(argsMatch[1]);

  const headerSize = 16;
  const totalSize = headerSize + 32 + 1 + 4 + argsBytes.length;
  const out = new Uint8Array(totalSize);

  // Molecule table header: totalSize, offset0 (code_hash), offset1 (hash_type), offset2 (args)
  writeUint32LE(out, 0, totalSize);
  writeUint32LE(out, 4, 16);
  writeUint32LE(out, 8, 48);
  writeUint32LE(out, 12, 49);

  out.set(codeHashBytes, 16);
  out[48] = hashTypeByte;
  writeUint32LE(out, 49, argsBytes.length);
  out.set(argsBytes, 53);

  return `0x${bytesToHex(out)}`;
}

/**
 * Extracts the Molecule-encoded `udt_script` hex string from a parsed Fiber invoice's
 * attributes, or returns `null` when the invoice is for native CKB.
 */
export function extractInvoiceUdtScriptHex(
  invoice: CkbInvoice
): HexQuantity | null {
  for (const attr of invoice.data.attrs) {
    if (
      attr &&
      typeof attr === "object" &&
      "udt_script" in attr &&
      typeof attr.udt_script === "string"
    ) {
      const trimmed = attr.udt_script.trim().toLowerCase();
      if (!trimmed) continue;
      return (trimmed.startsWith("0x") ? trimmed : `0x${trimmed}`) as HexQuantity;
    }
  }
  return null;
}
