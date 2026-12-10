import {
  FiberRpcClient,
  getPayeeFiberClient,
  getPayerFiberClient,
} from "./client";
import { getFiberConfig } from "./config";
import { FiberServiceError } from "./errors";
import {
  formatSmallestUnit,
  getChannelStateName,
  hexToBigInt,
  hexToNumber,
  inferCurrencyFromChainHash,
} from "./hex";
import type { CkbScript, FiberChannel, FiberReadinessSummary } from "./types";

export interface CheckFiberReadinessDeps {
  payeeClient?: FiberRpcClient;
  payerClient?: FiberRpcClient;
  defaultAsset?: string;
}

export function ckbScriptsEqual(
  a: CkbScript | null | undefined,
  b: CkbScript | null | undefined
): boolean {
  if (!a || !b) return false;
  return (
    a.code_hash.toLowerCase() === b.code_hash.toLowerCase() &&
    a.hash_type === b.hash_type &&
    a.args.toLowerCase() === b.args.toLowerCase()
  );
}

function channelMatchesAsset(
  channel: FiberChannel,
  targetAsset: string,
  targetUdtScript: CkbScript | null
): boolean {
  if (targetAsset === "CKB") {
    return !channel.funding_udt_type_script;
  }
  if (!targetUdtScript) return false;
  return ckbScriptsEqual(channel.funding_udt_type_script, targetUdtScript);
}

export async function checkFiberReadiness(
  deps?: CheckFiberReadinessDeps
): Promise<FiberReadinessSummary> {
  const config = getFiberConfig();
  const defaultAsset = (
    deps?.defaultAsset ??
    config.defaultAsset ??
    "NGN"
  )
    .trim()
    .toUpperCase();

  try {
    const payeeClient = deps?.payeeClient ?? getPayeeFiberClient();
    const payerClient = deps?.payerClient ?? getPayerFiberClient();

    const [
      payeeInfo,
      peersResult,
      payeeChannelsResult,
      payerInfo,
      payerChannelsResult,
    ] = await Promise.all([
      payeeClient.nodeInfo(),
      payeeClient.listPeers(),
      payeeClient.listChannels({}),
      config.isDualNode ? payerClient.nodeInfo() : Promise.resolve(null),
      config.isDualNode ? payerClient.listChannels({}) : Promise.resolve(null),
    ]);

    const isSingleNodeTopology =
      !payerInfo || payerInfo.pubkey === payeeInfo.pubkey;

    const payeeUdt =
      defaultAsset === "CKB"
        ? null
        : (payeeInfo.udt_cfg_infos.find(
            (u) => u.name.trim().toUpperCase() === defaultAsset
          ) ?? null);

    const effectivePayerInfo = payerInfo ?? payeeInfo;
    const payerUdt =
      defaultAsset === "CKB"
        ? null
        : (effectivePayerInfo.udt_cfg_infos.find(
            (u) => u.name.trim().toUpperCase() === defaultAsset
          ) ?? null);

    const assetWhitelistedOnPayee =
      defaultAsset === "CKB" ? true : Boolean(payeeUdt);
    const assetWhitelistedOnPayer =
      defaultAsset === "CKB"
        ? true
        : Boolean(
            payerUdt &&
              payeeUdt &&
              ckbScriptsEqual(payerUdt.script, payeeUdt.script)
          );

    const allChannels = payeeChannelsResult.channels;
    const readyChannels = allChannels.filter(
      (channel) =>
        getChannelStateName(channel.state) === "ChannelReady" && channel.enabled
    );

    const payerReadyChannels = payerChannelsResult
      ? payerChannelsResult.channels.filter(
          (channel) =>
            getChannelStateName(channel.state) === "ChannelReady" &&
            channel.enabled
        )
      : readyChannels;

    let totalLocalShannons = 0n;
    let totalRemoteShannons = 0n;
    let totalLocalAsset = 0n;
    let totalRemoteAsset = 0n;

    for (const channel of readyChannels) {
      if (!channel.funding_udt_type_script) {
        totalLocalShannons += hexToBigInt(channel.local_balance);
        totalRemoteShannons += hexToBigInt(channel.remote_balance);
      }
      if (
        channelMatchesAsset(
          channel,
          defaultAsset,
          payeeUdt?.script ?? null
        )
      ) {
        totalLocalAsset += hexToBigInt(channel.local_balance);
        totalRemoteAsset += hexToBigInt(channel.remote_balance);
      }
    }

    let payerOutboundAsset = 0n;
    let payerAssetReadyCount = 0;
    for (const channel of payerReadyChannels) {
      if (
        channelMatchesAsset(
          channel,
          defaultAsset,
          payerUdt?.script ?? null
        )
      ) {
        payerAssetReadyCount += 1;
        payerOutboundAsset += hexToBigInt(channel.local_balance);
      }
    }

    const currency = inferCurrencyFromChainHash(payeeInfo.chain_hash);
    const configuredUdts = payeeInfo.udt_cfg_infos.map((udt) => udt.name);
    const pendingChannelsCount = hexToNumber(payeeInfo.pending_channel_count);

    const canCreateInvoices = assetWhitelistedOnPayee;
    const canDispatchPayments =
      assetWhitelistedOnPayee &&
      assetWhitelistedOnPayer &&
      (isSingleNodeTopology
        ? payerAssetReadyCount >= 2 && payerOutboundAsset > 0n
        : payerAssetReadyCount >= 1 && payerOutboundAsset > 0n);

    let actionRequired: string | null = null;
    if (!assetWhitelistedOnPayee) {
      actionRequired = `Asset "${defaultAsset}" is not yet in the Payee Fiber node's udt_whitelist. Add it to config.yml and restart the node.`;
    } else if (!assetWhitelistedOnPayer) {
      actionRequired = `Asset "${defaultAsset}" is missing or mismatched on the Payer Fiber node's udt_whitelist.`;
    } else if (payerAssetReadyCount === 0) {
      actionRequired = `No ChannelReady "${defaultAsset}" Fiber channels found yet. Run \`bun run fiber:open-ngn-channel\` to open a funded ${defaultAsset} channel.`;
    } else if (isSingleNodeTopology && payerAssetReadyCount < 2) {
      actionRequired = `Single-node setup has 1 ready ${defaultAsset} channel. Connect a second payer node (FIBER_PAYER_RPC_URL) or a second channel to dispatch payments.`;
    } else if (!canDispatchPayments) {
      actionRequired = `Ready ${defaultAsset} channel exists, but Payer outbound ${defaultAsset} liquidity is 0.`;
    }

    return {
      connected: true,
      version: payeeInfo.version,
      pubkey: payeeInfo.pubkey,
      currency,
      defaultAsset,
      assetWhitelistedOnPayee,
      assetWhitelistedOnPayer,
      peersCount: peersResult.peers.length,
      channelsCount: allChannels.length,
      readyChannelsCount: readyChannels.length,
      pendingChannelsCount,
      totalLocalBalanceShannons: totalLocalShannons.toString(10),
      totalRemoteBalanceShannons: totalRemoteShannons.toString(10),
      totalLocalBalanceCkb: formatSmallestUnit(
        totalLocalShannons.toString(10),
        8
      ),
      totalRemoteBalanceCkb: formatSmallestUnit(
        totalRemoteShannons.toString(10),
        8
      ),
      totalLocalAssetSmallest: totalLocalAsset.toString(10),
      totalRemoteAssetSmallest: totalRemoteAsset.toString(10),
      totalLocalAssetFormatted: formatSmallestUnit(
        totalLocalAsset.toString(10),
        8
      ),
      totalRemoteAssetFormatted: formatSmallestUnit(
        totalRemoteAsset.toString(10),
        8
      ),
      configuredUdts,
      isSingleNodeTopology,
      canCreateInvoices,
      canDispatchPayments,
      actionRequired,
      error: null,
    };
  } catch (error) {
    const safeMessage =
      error instanceof FiberServiceError
        ? error.userMessage
        : "Unable to connect to the Fiber payment node.";

    return {
      connected: false,
      version: null,
      pubkey: null,
      currency: null,
      defaultAsset,
      assetWhitelistedOnPayee: false,
      assetWhitelistedOnPayer: false,
      peersCount: 0,
      channelsCount: 0,
      readyChannelsCount: 0,
      pendingChannelsCount: 0,
      totalLocalBalanceShannons: "0",
      totalRemoteBalanceShannons: "0",
      totalLocalBalanceCkb: "0",
      totalRemoteBalanceCkb: "0",
      totalLocalAssetSmallest: "0",
      totalRemoteAssetSmallest: "0",
      totalLocalAssetFormatted: "0",
      totalRemoteAssetFormatted: "0",
      configuredUdts: [],
      isSingleNodeTopology: true,
      canCreateInvoices: false,
      canDispatchPayments: false,
      actionRequired: "Start your local Fiber node and verify FIBER_RPC_URL.",
      error: safeMessage,
    };
  }
}
