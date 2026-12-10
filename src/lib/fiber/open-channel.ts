import { createHash } from "node:crypto";
import { getPayeeFiberClient, getPayerFiberClient } from "./client";
import { getFiberConfig } from "./config";
import {
  decimalToHexQuantity,
  formatSmallestUnit,
  getChannelStateName,
  parseDisplayUnitToSmallest,
} from "./hex";
import { ckbScriptsEqual } from "./readiness";

const BASE58_ALPHABET =
  "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function encodeBase58(bytes: Uint8Array): string {
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) {
    zeros += 1;
  }

  let num = 0n;
  for (const byte of bytes) {
    num = (num << 8n) + BigInt(byte);
  }

  let encoded = "";
  while (num > 0n) {
    const rem = Number(num % 58n);
    num /= 58n;
    encoded = BASE58_ALPHABET[rem] + encoded;
  }

  return "1".repeat(zeros) + encoded;
}

/**
 * Derives a Tentacle / libp2p secp256k1 PeerId (`Qm...`) from a 33-byte compressed hex pubkey.
 * Tentacle hashes the raw 33-byte secp256k1 compressed pubkey with SHA-256 multihash (`0x12, 0x20`).
 */
function deriveTentacleSecp256k1PeerId(pubkeyHex: string): string {
  const clean = pubkeyHex.startsWith("0x") ? pubkeyHex.slice(2) : pubkeyHex;
  const pubkeyBytes = Buffer.from(clean, "hex");
  const digest = createHash("sha256").update(pubkeyBytes).digest();
  const multihash = Buffer.concat([Buffer.from([0x12, 0x20]), digest]);
  return encodeBase58(multihash);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const amountNgnDisplay = process.argv[2] ?? "2000000"; // Default: 2,000,000 NGN channel capacity
  const payeeTcpPort = process.env.FIBER_PAYEE_P2P_PORT?.trim() || "8228";
  const config = getFiberConfig();

  if (!config.isDualNode) {
    console.error(
      "FIBER_PAYER_RPC_URL must point to a second Fiber node (e.g. http://localhost:8229) to open a channel."
    );
    process.exit(1);
  }

  const payeeClient = getPayeeFiberClient();
  const payerClient = getPayerFiberClient();

  const [payeeInfo, payerInfo] = await Promise.all([
    payeeClient.nodeInfo(),
    payerClient.nodeInfo(),
  ]);

  if (payeeInfo.pubkey === payerInfo.pubkey) {
    console.error(
      "Payee and Payer RPC URLs point to the exact same Fiber node pubkey. Start Node 2 with its own key."
    );
    process.exit(1);
  }

  const assetName = config.defaultAsset;
  const payeeUdt = payeeInfo.udt_cfg_infos.find(
    (u) => u.name.trim().toUpperCase() === assetName
  );
  const payerUdt = payerInfo.udt_cfg_infos.find(
    (u) => u.name.trim().toUpperCase() === assetName
  );

  if (!payeeUdt) {
    console.error(
      `Payee node (${config.payee.rpcUrl}) does not have "${assetName}" in udt_cfg_infos yet. Restart Node 1 after updating config.yml.`
    );
    process.exit(1);
  }
  if (!payerUdt) {
    console.error(
      `Payer node (${config.payer.rpcUrl}) does not have "${assetName}" in udt_cfg_infos yet.`
    );
    process.exit(1);
  }
  if (!ckbScriptsEqual(payeeUdt.script, payerUdt.script)) {
    console.error(
      `"${assetName}" UDT script mismatch between Payee and Payer nodes!`
    );
    process.exit(1);
  }

  // Check if a ready or pending channel for this UDT already exists
  const existingChannels = await payerClient.listChannels({
    pubkey: payeeInfo.pubkey,
  });
  const matchingExisting = existingChannels.channels.find((ch) =>
    ckbScriptsEqual(ch.funding_udt_type_script, payerUdt.script)
  );

  if (matchingExisting) {
    const stateName = getChannelStateName(matchingExisting.state);
    if (stateName === "ChannelReady") {
      console.log(
        `✓ ${assetName} channel is ALREADY ChannelReady! (channel_id=${matchingExisting.channel_id})`
      );
      return;
    }
    console.log(
      `Existing ${assetName} channel found in state "${stateName}" (${matchingExisting.channel_id}). Waiting for ChannelReady...`
    );
  } else {
    // Ensure peers are connected
    const payerPeers = await payerClient.listPeers();
    const alreadyConnected = payerPeers.peers.some(
      (p) => p.pubkey === payeeInfo.pubkey
    );

    if (!alreadyConnected) {
      const announcedPayeeAddr = payeeInfo.addresses[0];
      const announcedPayerAddr = payerInfo.addresses[0];

      if (announcedPayeeAddr) {
        console.log(`Connecting Payer -> Payee (${announcedPayeeAddr})...`);
        await payerClient.connectPeer(announcedPayeeAddr, true);
      } else if (announcedPayerAddr) {
        console.log(`Connecting Payee -> Payer (${announcedPayerAddr})...`);
        await payeeClient.connectPeer(announcedPayerAddr, true);
      } else {
        const payeePeerId = deriveTentacleSecp256k1PeerId(payeeInfo.pubkey);
        const multiaddr = `/ip4/127.0.0.1/tcp/${payeeTcpPort}/p2p/${payeePeerId}`;
        console.log(`Connecting Payer -> Payee (${multiaddr})...`);
        await payerClient.connectPeer(multiaddr, true);
      }
      await sleep(1500);
    }

    const fundingSmallest = parseDisplayUnitToSmallest(amountNgnDisplay, 8);
    console.log(
      `Opening ${formatSmallestUnit(fundingSmallest, 8)} ${assetName} Fiber channel from Payer (${config.payer.rpcUrl}) -> Payee (${config.payee.rpcUrl})...`
    );

    const opened = await payerClient.openChannel({
      pubkey: payeeInfo.pubkey,
      funding_amount: decimalToHexQuantity(fundingSmallest),
      public: true,
      funding_udt_type_script: payerUdt.script,
    });

    console.log(
      `✓ Channel funding initiated! temporary_channel_id=${opened.temporary_channel_id}`
    );
  }

  // Poll up to 150s for CKB Testnet L1 funding tx confirmation -> ChannelReady
  for (let i = 1; i <= 38; i++) {
    await sleep(4000);
    const list = await payerClient.listChannels({ pubkey: payeeInfo.pubkey });
    const ch = list.channels.find((c) =>
      ckbScriptsEqual(c.funding_udt_type_script, payerUdt.script)
    );
    if (!ch) continue;
    const state = getChannelStateName(ch.state);
    console.log(`  [${i * 4}s] Channel ${ch.channel_id} state: ${state}`);
    if (state === "ChannelReady") {
      console.log(
        `\n✓ ${assetName} Fiber channel is ChannelReady! Ready for live ${assetName} payments.`
      );
      return;
    }
  }

  console.log(
    `\nChannel is still awaiting L1 block confirmations. Re-run \`bun run fiber:check\` in ~30s to confirm ChannelReady.`
  );
}

main().catch((error) => {
  console.error("Failed to open Fiber UDT channel:", error);
  process.exit(1);
});
