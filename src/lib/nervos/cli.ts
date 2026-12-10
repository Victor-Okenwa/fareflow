import { ccc } from "@ckb-ccc/core";
import { FiberRpcClient } from "@/lib/fiber/client";
import { parseDisplayUnitToSmallest } from "@/lib/fiber/hex";
import type { CkbScript, Hash256, HexQuantity } from "@/lib/fiber/types";
import {
  ensureIssuerPrivateKeyInEnv,
  getConfiguredIssuerPrivateKey,
  NGN_TOKEN_DECIMALS,
} from "./config";
import {
  createCkbTestnetClient,
  deriveNgnXudtDescriptor,
  formatFiberUdtWhitelistYaml,
  mintNgnXudtOnTestnet,
  queryL1AccountBalance,
  type L1AccountBalance,
  type MintRecipientTarget,
} from "./xudt";

interface DiscoveredFiberNode {
  label: string;
  rpcUrl: string;
  pubkey: string;
  lockScript: CkbScript;
  hasNgnWhitelisted: boolean;
}

async function tryDiscoverFiberNode(
  label: string,
  rpcUrl: string
): Promise<DiscoveredFiberNode | null> {
  try {
    const client = new FiberRpcClient({ rpcUrl, timeoutMs: 3500 });
    const info = await client.nodeInfo();
    const hasNgnWhitelisted = info.udt_cfg_infos.some(
      (u) => u.name.trim().toUpperCase() === "NGN"
    );
    return {
      label,
      rpcUrl,
      pubkey: info.pubkey,
      lockScript: info.default_funding_lock_script,
      hasNgnWhitelisted,
    };
  } catch {
    return null;
  }
}

async function discoverLocalFiberNodes(): Promise<DiscoveredFiberNode[]> {
  const payeeUrl = (
    process.env.FIBER_RPC_URL || "http://localhost:8227"
  ).trim();
  const payerUrl = (
    process.env.FIBER_PAYER_RPC_URL || "http://localhost:8228"
  ).trim();

  const candidates: Array<{ label: string; url: string }> = [
    { label: `Fiber Payee Node (${payeeUrl})`, url: payeeUrl },
  ];
  if (payerUrl !== payeeUrl) {
    candidates.push({
      label: `Fiber Payer Node (${payerUrl})`,
      url: payerUrl,
    });
  }

  const results = await Promise.all(
    candidates.map((c) => tryDiscoverFiberNode(c.label, c.url))
  );
  return results.filter((n): n is DiscoveredFiberNode => n !== null);
}

function printBalanceCard(bal: L1AccountBalance): void {
  console.log(`  • ${bal.label}`);
  console.log(`    Address:   ${bal.address}`);
  console.log(
    `    CKB (L1):  ${bal.totalCkbFormatted} CKB total (${bal.freeCkbFormatted} CKB free)`
  );
  console.log(`    NGN xUDT:  ₦${bal.ngnFormatted} (${bal.ngnFormatted} NGN)`);
}

async function runInit(): Promise<void> {
  const { privateKey, created } = ensureIssuerPrivateKeyInEnv();
  const client = createCkbTestnetClient();
  const { signer, descriptor } = await deriveNgnXudtDescriptor(
    privateKey,
    client
  );
  const issuerAddrObj = await signer.getRecommendedAddressObj();

  const issuerLock: CkbScript = {
    code_hash: issuerAddrObj.script.codeHash as Hash256,
    hash_type: issuerAddrObj.script.hashType as CkbScript["hash_type"],
    args: issuerAddrObj.script.args as HexQuantity,
  };

  const [issuerBalance, fiberNodes] = await Promise.all([
    queryL1AccountBalance({
      label: "NGN xUDT Issuer Wallet",
      lockScript: issuerLock,
      xudtScript: descriptor.xudtScript,
      client,
    }),
    discoverLocalFiberNodes(),
  ]);

  console.log("============================================================");
  console.log(" FareFlow — Nervos CKB Testnet NGN xUDT Setup (Phase A)");
  console.log("============================================================");
  console.log(
    created
      ? "✓ Generated new CKB_ISSUER_PRIVATE_KEY and saved it to .env"
      : "✓ Loaded existing CKB_ISSUER_PRIVATE_KEY from .env"
  );
  console.log("");
  console.log("1. L1 Account Balances:");
  printBalanceCard(issuerBalance);

  for (const node of fiberNodes) {
    const nodeBal = await queryL1AccountBalance({
      label: `${node.label}${node.hasNgnWhitelisted ? " [NGN whitelisted]" : " [NGN not in config.yml yet]"}`,
      lockScript: node.lockScript,
      xudtScript: descriptor.xudtScript,
      client,
    });
    printBalanceCard(nodeBal);
  }

  console.log("");
  console.log("2. Derived NGN xUDT Script (CKB Testnet):");
  console.log(JSON.stringify(descriptor.xudtScript, null, 2));

  console.log("");
  console.log(
    "3. Fiber Node `config.yml` Snippet (add under `udt_whitelist:` on BOTH nodes):"
  );
  console.log("------------------------------------------------------------");
  console.log(formatFiberUdtWhitelistYaml(descriptor));
  console.log("------------------------------------------------------------");

  const minRequiredShannons = 600n * 100_000_000n; // 600 CKB
  if (BigInt(issuerBalance.freeCkbShannons) < minRequiredShannons) {
    console.log("");
    console.log("ACTION REQUIRED — Fund Issuer Wallet on CKB Testnet Faucet:");
    console.log(`  1. Open:    https://faucet.nervos.org`);
    console.log(`  2. Address: ${issuerBalance.address}`);
    console.log(
      `  3. Claim Testnet CKB (10,000 CKB recommended — covers minting NGN xUDT + funding Fiber nodes).`
    );
    console.log(`  4. Once funded, run: bun run ckb:ngn mint`);
  } else {
    console.log("");
    console.log(
      "✓ Issuer wallet has sufficient Testnet CKB! Ready to mint via: bun run ckb:ngn mint"
    );
  }
}

async function runBalance(): Promise<void> {
  const privateKey = getConfiguredIssuerPrivateKey();
  if (!privateKey) {
    console.error(
      "CKB_ISSUER_PRIVATE_KEY is not set in .env. Run `bun run ckb:ngn init` first."
    );
    process.exit(1);
  }

  const client = createCkbTestnetClient();
  const { signer, descriptor } = await deriveNgnXudtDescriptor(
    privateKey,
    client
  );
  const issuerAddrObj = await signer.getRecommendedAddressObj();

  const issuerLock: CkbScript = {
    code_hash: issuerAddrObj.script.codeHash as Hash256,
    hash_type: issuerAddrObj.script.hashType as CkbScript["hash_type"],
    args: issuerAddrObj.script.args as HexQuantity,
  };

  const [issuerBal, fiberNodes] = await Promise.all([
    queryL1AccountBalance({
      label: "NGN xUDT Issuer Wallet",
      lockScript: issuerLock,
      xudtScript: descriptor.xudtScript,
      client,
    }),
    discoverLocalFiberNodes(),
  ]);

  console.log("CKB Testnet L1 & NGN xUDT Balances:");
  printBalanceCard(issuerBal);

  for (const node of fiberNodes) {
    const bal = await queryL1AccountBalance({
      label: `${node.label}${node.hasNgnWhitelisted ? " [NGN whitelisted]" : ""}`,
      lockScript: node.lockScript,
      xudtScript: descriptor.xudtScript,
      client,
    });
    printBalanceCard(bal);
  }
}

async function runMint(args: string[]): Promise<void> {
  const privateKey = getConfiguredIssuerPrivateKey();
  if (!privateKey) {
    console.error(
      "CKB_ISSUER_PRIVATE_KEY is not set in .env. Run `bun run ckb:ngn init` first."
    );
    process.exit(1);
  }

  const amountArg = args.find((a) => !a.startsWith("--")) ?? "5000000";
  const toFlag = args.find((a) => a.startsWith("--to="));
  const amountSmallest = BigInt(
    parseDisplayUnitToSmallest(amountArg, NGN_TOKEN_DECIMALS)
  );

  const client = createCkbTestnetClient();
  const { signer, descriptor } = await deriveNgnXudtDescriptor(
    privateKey,
    client
  );
  const issuerAddrObj = await signer.getRecommendedAddressObj();
  const issuerLock: CkbScript = {
    code_hash: issuerAddrObj.script.codeHash as Hash256,
    hash_type: issuerAddrObj.script.hashType as CkbScript["hash_type"],
    args: issuerAddrObj.script.args as HexQuantity,
  };

  const issuerBal = await queryL1AccountBalance({
    label: "Issuer",
    lockScript: issuerLock,
    xudtScript: descriptor.xudtScript,
    client,
  });

  if (BigInt(issuerBal.freeCkbShannons) < 300n * 100_000_000n) {
    console.error(
      `Issuer wallet (${issuerBal.address}) only has ${issuerBal.freeCkbFormatted} free CKB.`
    );
    console.error(
      `Claim Testnet CKB from https://faucet.nervos.org first, then re-run \`bun run ckb:ngn mint\`.`
    );
    process.exit(1);
  }

  const targets: MintRecipientTarget[] = [];

  if (toFlag) {
    const rawAddr = toFlag.slice("--to=".length).trim();
    const parsedAddr = await ccc.Address.fromString(rawAddr, client);
    targets.push({
      label: rawAddr,
      lockScript: {
        code_hash: parsedAddr.script.codeHash as Hash256,
        hash_type: parsedAddr.script.hashType as CkbScript["hash_type"],
        args: parsedAddr.script.args as HexQuantity,
      },
      ngnAmountSmallest: amountSmallest,
    });
  } else {
    const fiberNodes = await discoverLocalFiberNodes();
    if (fiberNodes.length === 0) {
      console.error(
        "No running local Fiber nodes reachable on FIBER_RPC_URL / FIBER_PAYER_RPC_URL (nor --to=<ckt1...> provided)."
      );
      process.exit(1);
    }

    let remainingIssuerFreeCkb = BigInt(issuerBal.freeCkbShannons);
    const minNodeFreeCkb = 600n * 100_000_000n;
    const bonusNodeCkb = 1000n * 100_000_000n; // 1,000 CKB plain cell for channel opening

    // Deduplicate in case both URLs point to the same node pubkey
    const seenArgs = new Set<string>();
    for (const node of fiberNodes) {
      const key = `${node.lockScript.code_hash}:${node.lockScript.args}`;
      if (seenArgs.has(key)) continue;
      seenArgs.add(key);

      const nodeBal = await queryL1AccountBalance({
        label: node.label,
        lockScript: node.lockScript,
        xudtScript: descriptor.xudtScript,
        client,
      });

      let extraPlainCkbShannons = 0n;
      if (
        BigInt(nodeBal.freeCkbShannons) < minNodeFreeCkb &&
        remainingIssuerFreeCkb > 2000n * 100_000_000n
      ) {
        extraPlainCkbShannons = bonusNodeCkb;
        remainingIssuerFreeCkb -= bonusNodeCkb;
      }

      targets.push({
        label: `${node.label} (${nodeBal.address})`,
        lockScript: node.lockScript,
        ngnAmountSmallest: amountSmallest,
        extraPlainCkbShannons,
      });
    }
  }

  console.log(`Minting ${amountArg} NGN xUDT on CKB Testnet to:`);
  for (const t of targets) {
    const extraNote =
      t.extraPlainCkbShannons && t.extraPlainCkbShannons > 0n
        ? " (+ 1,000 plain CKB for Fiber channel capacity)"
        : "";
    console.log(`  • ${t.label}${extraNote}`);
  }

  const { txHash } = await mintNgnXudtOnTestnet({
    issuerPrivateKey: privateKey,
    targets,
  });

  console.log("");
  console.log(`✓ Mint transaction broadcast! TxHash: ${txHash}`);
  console.log(
    `  Explorer: https://pudge.explorer.nervos.org/transaction/${txHash}`
  );
  console.log(
    "  Wait ~15–30 seconds for L1 block confirmation, then run `bun run ckb:ngn balance`."
  );
}

async function main() {
  const [subcommand = "init", ...rest] = process.argv.slice(2);

  switch (subcommand) {
    case "init":
      await runInit();
      break;
    case "balance":
      await runBalance();
      break;
    case "mint":
      await runMint(rest);
      break;
    default:
      console.error(
        `Unknown subcommand "${subcommand}". Usage: bun run ckb:ngn <init | balance | mint [amountNgn] [--to=ckt1...]>`
      );
      process.exit(1);
  }
}

main().catch((error) => {
  console.error("ckb:ngn failed:", error);
  process.exit(1);
});
