import { FiberRpcClient, getPayeeFiberClient, getPayerFiberClient } from "./client";
import { getFiberConfig } from "./config";
import { FiberServiceError } from "./errors";
import {
  formatSmallestUnit,
  getChannelStateName,
  hexToBigInt,
  hexToNumber,
  inferCurrencyFromChainHash,
} from "./hex";
import type { FiberReadinessSummary } from "./types";

export interface CheckFiberReadinessDeps {
  payeeClient?: FiberRpcClient;
  payerClient?: FiberRpcClient;
}

export async function checkFiberReadiness(
  deps?: CheckFiberReadinessDeps
): Promise<FiberReadinessSummary> {
  try {
    const config = getFiberConfig();
    const payeeClient = deps?.payeeClient ?? getPayeeFiberClient();
    const payerClient = deps?.payerClient ?? getPayerFiberClient();

    const [payeeInfo, peersResult, payeeChannelsResult, payerInfo, payerChannelsResult] =
      await Promise.all([
        payeeClient.nodeInfo(),
        payeeClient.listPeers(),
        payeeClient.listChannels({}),
        config.isDualNode ? payerClient.nodeInfo() : Promise.resolve(null),
        config.isDualNode ? payerClient.listChannels({}) : Promise.resolve(null),
      ]);

    const isSingleNodeTopology =
      !payerInfo || payerInfo.pubkey === payeeInfo.pubkey;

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

    for (const channel of readyChannels) {
      if (!channel.funding_udt_type_script) {
        totalLocalShannons += hexToBigInt(channel.local_balance);
        totalRemoteShannons += hexToBigInt(channel.remote_balance);
      }
    }

    const currency = inferCurrencyFromChainHash(payeeInfo.chain_hash);
    const configuredUdts = payeeInfo.udt_cfg_infos.map((udt) => udt.name);
    const pendingChannelsCount = hexToNumber(payeeInfo.pending_channel_count);

    const canDispatchPayments = isSingleNodeTopology
      ? readyChannels.length >= 2 && totalLocalShannons > 0n
      : payerReadyChannels.some(
          (channel) =>
            !channel.funding_udt_type_script &&
            hexToBigInt(channel.local_balance) > 0n
        );

    let actionRequired: string | null = null;
    if (readyChannels.length === 0) {
      actionRequired =
        "No active Fiber payment channels found yet. Invoices can be created, but sending payments requires at least one funded ChannelReady channel (or two channels for single-node self-payment).";
    } else if (isSingleNodeTopology && readyChannels.length < 2) {
      actionRequired =
        "Single-node setup currently has 1 ready channel. Sending circular self-payments requires a second channel (or an external/second payer node).";
    } else if (!canDispatchPayments) {
      actionRequired =
        "Ready channels exist, but outbound local liquidity is 0. Fund outbound balance or open a funded channel to dispatch payments.";
    }

    return {
      connected: true,
      version: payeeInfo.version,
      pubkey: payeeInfo.pubkey,
      currency,
      peersCount: peersResult.peers.length,
      channelsCount: allChannels.length,
      readyChannelsCount: readyChannels.length,
      pendingChannelsCount,
      totalLocalBalanceShannons: totalLocalShannons.toString(10),
      totalRemoteBalanceShannons: totalRemoteShannons.toString(10),
      totalLocalBalanceCkb: formatSmallestUnit(totalLocalShannons.toString(10), 8),
      totalRemoteBalanceCkb: formatSmallestUnit(
        totalRemoteShannons.toString(10),
        8
      ),
      configuredUdts,
      isSingleNodeTopology,
      canCreateInvoices: true,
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
      peersCount: 0,
      channelsCount: 0,
      readyChannelsCount: 0,
      pendingChannelsCount: 0,
      totalLocalBalanceShannons: "0",
      totalRemoteBalanceShannons: "0",
      totalLocalBalanceCkb: "0",
      totalRemoteBalanceCkb: "0",
      configuredUdts: [],
      isSingleNodeTopology: true,
      canCreateInvoices: false,
      canDispatchPayments: false,
      actionRequired: "Start your local Fiber node and verify FIBER_RPC_URL.",
      error: safeMessage,
    };
  }
}
