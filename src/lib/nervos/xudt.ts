import { ccc } from "@ckb-ccc/core";
import { udt } from "@ckb-ccc/udt";
import { formatSmallestUnit } from "@/lib/fiber/hex";
import type { CkbScript, Hash256, HexQuantity } from "@/lib/fiber/types";
import {
  getCkbTestnetRpcUrl,
  NGN_TOKEN_DECIMALS,
  NGN_TOKEN_SYMBOL,
} from "./config";

export interface DerivedNgnXudtDescriptor {
  symbol: string;
  decimals: number;
  issuerAddress: string;
  ownerLockHash: Hash256;
  xudtScript: CkbScript;
  codeOutPoint: {
    txHash: Hash256;
    index: bigint;
  };
  typeIdDepScript: CkbScript | null;
}

export interface L1AccountBalance {
  label: string;
  address: string;
  lockScript: CkbScript;
  totalCkbShannons: string;
  totalCkbFormatted: string;
  freeCkbShannons: string;
  freeCkbFormatted: string;
  ngnSmallestUnits: string;
  ngnFormatted: string;
}

export interface MintRecipientTarget {
  label: string;
  lockScript: CkbScript;
  ngnAmountSmallest: bigint;
  extraPlainCkbShannons?: bigint;
}

export function createCkbTestnetClient(rpcUrl = getCkbTestnetRpcUrl()) {
  return new ccc.ClientPublicTestnet({ url: rpcUrl });
}

export async function deriveNgnXudtDescriptor(
  issuerPrivateKey: `0x${string}`,
  client = createCkbTestnetClient()
): Promise<{
  client: ccc.ClientPublicTestnet;
  signer: ccc.SignerCkbPrivateKey;
  token: udt.Udt;
  descriptor: DerivedNgnXudtDescriptor;
}> {
  const signer = new ccc.SignerCkbPrivateKey(client, issuerPrivateKey);
  const addressObj = await signer.getRecommendedAddressObj();
  const ownerLockHash = addressObj.script.hash() as Hash256;

  const knownXudt = await client.getKnownScript(ccc.KnownScript.XUdt);
  const firstDep = knownXudt.cellDeps[0];
  if (!firstDep) {
    throw new Error("CKB Testnet KnownScript.XUdt is missing cellDeps.");
  }

  const xudtScript: CkbScript = {
    code_hash: knownXudt.codeHash as Hash256,
    hash_type: knownXudt.hashType as CkbScript["hash_type"],
    args: ownerLockHash as HexQuantity,
  };

  const typeIdDepScript: CkbScript | null = firstDep.type
    ? {
        code_hash: firstDep.type.codeHash as Hash256,
        hash_type: firstDep.type.hashType as CkbScript["hash_type"],
        args: firstDep.type.args as HexQuantity,
      }
    : null;

  const codeOutPoint = {
    txHash: firstDep.cellDep.outPoint.txHash as Hash256,
    index: BigInt(firstDep.cellDep.outPoint.index),
  };

  const token = new udt.Udt(codeOutPoint, {
    codeHash: xudtScript.code_hash,
    hashType: xudtScript.hash_type,
    args: xudtScript.args,
  });

  return {
    client,
    signer,
    token,
    descriptor: {
      symbol: NGN_TOKEN_SYMBOL,
      decimals: NGN_TOKEN_DECIMALS,
      issuerAddress: addressObj.toString(),
      ownerLockHash,
      xudtScript,
      codeOutPoint,
      typeIdDepScript,
    },
  };
}

export function lockScriptToTestnetAddress(
  lockScript: CkbScript,
  client: ccc.Client
): string {
  const script = ccc.Script.from({
    codeHash: lockScript.code_hash,
    hashType: lockScript.hash_type,
    args: lockScript.args,
  });
  return ccc.Address.fromScript(script, client).toString();
}

export async function queryL1AccountBalance(params: {
  label: string;
  lockScript: CkbScript;
  xudtScript: CkbScript;
  client: ccc.Client;
}): Promise<L1AccountBalance> {
  const { label, lockScript, xudtScript, client } = params;
  const cccLock = ccc.Script.from({
    codeHash: lockScript.code_hash,
    hashType: lockScript.hash_type,
    args: lockScript.args,
  });
  const cccType = ccc.Script.from({
    codeHash: xudtScript.code_hash,
    hashType: xudtScript.hash_type,
    args: xudtScript.args,
  });

  const address = ccc.Address.fromScript(cccLock, client).toString();
  const totalCkb = await client.getBalance([cccLock]);

  // Free plain CKB cells (cells with no type script and empty data)
  let freeCkb = 0n;
  for await (const cell of client.findCellsByLock(cccLock, null, true)) {
    if (!cell.cellOutput.type && (!cell.outputData || cell.outputData === "0x")) {
      freeCkb += cell.cellOutput.capacity;
    }
  }

  // Sum 128-bit little-endian xUDT amounts across matching type-script cells
  let ngnUnits = 0n;
  for await (const cell of client.findCellsByLock(cccLock, cccType, true)) {
    const bytes = ccc.bytesFrom(cell.outputData);
    if (bytes.length >= 16) {
      ngnUnits += ccc.numLeFromBytes(bytes.slice(0, 16));
    }
  }

  return {
    label,
    address,
    lockScript,
    totalCkbShannons: totalCkb.toString(10),
    totalCkbFormatted: formatSmallestUnit(totalCkb.toString(10), 8),
    freeCkbShannons: freeCkb.toString(10),
    freeCkbFormatted: formatSmallestUnit(freeCkb.toString(10), 8),
    ngnSmallestUnits: ngnUnits.toString(10),
    ngnFormatted: formatSmallestUnit(
      ngnUnits.toString(10),
      NGN_TOKEN_DECIMALS
    ),
  };
}

export async function mintNgnXudtOnTestnet(params: {
  issuerPrivateKey: `0x${string}`;
  targets: readonly MintRecipientTarget[];
  rpcUrl?: string;
}): Promise<{ txHash: string; descriptor: DerivedNgnXudtDescriptor }> {
  if (params.targets.length === 0) {
    throw new Error("At least one mint target is required.");
  }

  const client = createCkbTestnetClient(params.rpcUrl);
  const { signer, token, descriptor } = await deriveNgnXudtDescriptor(
    params.issuerPrivateKey,
    client
  );

  const mintEntries = params.targets.map((target) => ({
    to: ccc.Script.from({
      codeHash: target.lockScript.code_hash,
      hashType: target.lockScript.hash_type,
      args: target.lockScript.args,
    }),
    amount: target.ngnAmountSmallest,
  }));

  const { res: tx } = await token.mint(signer, mintEntries);

  // Optionally attach plain CKB capacity outputs so Fiber nodes can open channels without separate faucet claims
  for (const target of params.targets) {
    if (target.extraPlainCkbShannons && target.extraPlainCkbShannons > 0n) {
      tx.addOutput({
        lock: ccc.Script.from({
          codeHash: target.lockScript.code_hash,
          hashType: target.lockScript.hash_type,
          args: target.lockScript.args,
        }),
        capacity: target.extraPlainCkbShannons,
      });
    }
  }

  await tx.completeInputsByCapacity(signer);
  await tx.completeFeeBy(signer);

  const txHash = await signer.sendTransaction(tx);
  return { txHash, descriptor };
}

/**
 * Formats the exact `udt_whitelist` YAML entry for Fiber `v0.10.1` `config.yml`.
 */
export function formatFiberUdtWhitelistYaml(
  descriptor: DerivedNgnXudtDescriptor,
  autoAcceptAmountSmallest = 10_000_000_000n // 100 NGN
): string {
  const cellDepBlock = descriptor.typeIdDepScript
    ? [
        "    cell_deps:",
        "      - type_id:",
        `          code_hash: ${descriptor.typeIdDepScript.code_hash}`,
        `          hash_type: ${descriptor.typeIdDepScript.hash_type}`,
        `          args: ${descriptor.typeIdDepScript.args}`,
      ].join("\n")
    : [
        "    cell_deps:",
        "      - cell_dep:",
        "          out_point:",
        `            tx_hash: ${descriptor.codeOutPoint.txHash}`,
        `            index: 0x${descriptor.codeOutPoint.index.toString(16)}`,
        "          dep_type: code",
      ].join("\n");

  return [
    `  - name: ${descriptor.symbol}`,
    "    script:",
    `      code_hash: ${descriptor.xudtScript.code_hash}`,
    `      hash_type: ${descriptor.xudtScript.hash_type}`,
    `      args: ${descriptor.xudtScript.args}`,
    cellDepBlock,
    `    auto_accept_amount: ${autoAcceptAmountSmallest.toString(10)}`,
  ].join("\n");
}
