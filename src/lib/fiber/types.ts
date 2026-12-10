export type HexQuantity = `0x${string}`;
export type Hash256 = `0x${string}`;
export type Pubkey = string;

export type FiberCurrency = "Fibt" | "Fibb" | "Fibd";
export type HashAlgorithm = "ckb_hash" | "sha256";

export interface CkbScript {
  code_hash: Hash256;
  hash_type: "type" | "data" | "data1" | "data2";
  args: HexQuantity;
}

export interface UdtArgInfo {
  name: string;
  script: CkbScript;
  auto_accept_amount?: HexQuantity | null;
  cell_deps: unknown[];
}

export interface FiberNodeInfo {
  version: string;
  commit_hash: string;
  pubkey: Pubkey;
  features: string[];
  node_name: string | null;
  addresses: string[];
  chain_hash: Hash256;
  open_channel_auto_accept_min_ckb_funding_amount: HexQuantity;
  auto_accept_channel_ckb_funding_amount: HexQuantity;
  default_funding_lock_script: CkbScript;
  tlc_expiry_delta: HexQuantity;
  tlc_min_value: HexQuantity;
  tlc_fee_proportional_millionths: HexQuantity;
  channel_count: HexQuantity;
  pending_channel_count: HexQuantity;
  peers_count: HexQuantity;
  udt_cfg_infos: UdtArgInfo[];
}

export interface FiberPeerInfo {
  pubkey: Pubkey;
  address: string;
}

export interface ListPeersResult {
  peers: FiberPeerInfo[];
}

export type FiberChannelStateName =
  | "NegotiatingFunding"
  | "CollaboratingFundingTx"
  | "SigningCommitment"
  | "AwaitingTxSignatures"
  | "AwaitingChannelReady"
  | "ChannelReady"
  | "ShuttingDown"
  | "Closed"
  | "Stale";

export type FiberChannelState =
  | FiberChannelStateName
  | {
      state_name: FiberChannelStateName;
      state_flags?: unknown;
    };

export interface FiberChannel {
  channel_id: Hash256;
  is_public: boolean;
  is_acceptor: boolean;
  is_one_way: boolean;
  channel_outpoint: HexQuantity | null;
  pubkey: Pubkey;
  funding_udt_type_script: CkbScript | null;
  state: FiberChannelState;
  local_balance: HexQuantity;
  offered_tlc_balance: HexQuantity;
  remote_balance: HexQuantity;
  received_tlc_balance: HexQuantity;
  pending_tlcs: unknown[];
  latest_commitment_transaction_hash: Hash256 | null;
  created_at: HexQuantity;
  enabled: boolean;
  tlc_expiry_delta: HexQuantity;
  tlc_fee_proportional_millionths: HexQuantity;
  shutdown_transaction_hash: Hash256 | null;
  failure_detail: string | null;
}

export interface ListChannelsParams {
  pubkey?: Pubkey;
  include_closed?: boolean;
  only_pending?: boolean;
}

export interface ListChannelsResult {
  channels: FiberChannel[];
}

export interface OpenChannelParams {
  pubkey: Pubkey;
  funding_amount: HexQuantity;
  public?: boolean;
  one_way?: boolean;
  funding_udt_type_script?: CkbScript;
}

export interface OpenChannelResult {
  temporary_channel_id: Hash256;
}

export type CkbInvoiceStatus =
  | "Open"
  | "Cancelled"
  | "Expired"
  | "Received"
  | "Paid";

export interface CkbInvoice {
  currency: FiberCurrency;
  amount: HexQuantity | null;
  signature: string | null;
  data: {
    timestamp: HexQuantity;
    payment_hash: Hash256;
    attrs: Array<Record<string, unknown>>;
  };
}

export interface NewInvoiceParams {
  amount: HexQuantity;
  currency: FiberCurrency;
  description?: string;
  expiry?: HexQuantity;
  payment_preimage?: Hash256;
  payment_hash?: Hash256;
  fallback_address?: string;
  final_expiry_delta?: HexQuantity;
  udt_type_script?: CkbScript;
  hash_algorithm?: HashAlgorithm;
  allow_mpp?: boolean;
  allow_trampoline_routing?: boolean;
}

export interface NewInvoiceResult {
  invoice_address: string;
  invoice: CkbInvoice;
}

export interface ParseInvoiceResult {
  invoice: CkbInvoice;
}

export interface GetInvoiceResult {
  invoice_address: string;
  invoice: CkbInvoice;
  status: CkbInvoiceStatus;
}

export type FiberPaymentStatus = "Created" | "Inflight" | "Success" | "Failed";

export interface SendPaymentParams {
  target_pubkey?: Pubkey;
  amount?: HexQuantity;
  payment_hash?: Hash256;
  final_tlc_expiry_delta?: HexQuantity;
  tlc_expiry_limit?: HexQuantity;
  invoice?: string;
  timeout?: HexQuantity;
  max_fee_amount?: HexQuantity;
  max_fee_rate?: HexQuantity;
  max_parts?: HexQuantity;
  trampoline_hops?: Pubkey[];
  keysend?: boolean;
  udt_type_script?: CkbScript;
  allow_self_payment?: boolean;
  custom_records?: Record<string, HexQuantity>;
  dry_run?: boolean;
}

export interface FiberPaymentResult {
  payment_hash: Hash256;
  payment_preimage: Hash256 | null;
  status: FiberPaymentStatus;
  created_at: HexQuantity;
  last_updated_at: HexQuantity;
  failed_error: string | null;
  fee: HexQuantity;
  custom_records?: Record<string, HexQuantity> | null;
  routers?: unknown[];
}

export interface ListPaymentsParams {
  status?: FiberPaymentStatus;
  limit?: HexQuantity;
  after?: Hash256;
}

export interface ListPaymentsResult {
  payments: FiberPaymentResult[];
  last_cursor?: Hash256 | null;
}

export interface FiberReadinessSummary {
  connected: boolean;
  version: string | null;
  pubkey: Pubkey | null;
  currency: FiberCurrency | null;
  defaultAsset: string;
  assetWhitelistedOnPayee: boolean;
  assetWhitelistedOnPayer: boolean;
  peersCount: number;
  channelsCount: number;
  readyChannelsCount: number;
  pendingChannelsCount: number;
  totalLocalBalanceShannons: string;
  totalRemoteBalanceShannons: string;
  totalLocalBalanceCkb: string;
  totalRemoteBalanceCkb: string;
  totalLocalAssetSmallest: string;
  totalRemoteAssetSmallest: string;
  totalLocalAssetFormatted: string;
  totalRemoteAssetFormatted: string;
  configuredUdts: string[];
  isSingleNodeTopology: boolean;
  canCreateInvoices: boolean;
  canDispatchPayments: boolean;
  actionRequired: string | null;
  error: string | null;
}
