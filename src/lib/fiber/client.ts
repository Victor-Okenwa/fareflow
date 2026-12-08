import { getFiberConfig, type FiberNodeEndpointConfig } from "./config";
import { classifyFiberRpcError, FiberServiceError } from "./errors";
import { normalizeHash256 } from "./hex";
import type {
  FiberNodeInfo,
  FiberPaymentResult,
  GetInvoiceResult,
  ListChannelsParams,
  ListChannelsResult,
  ListPaymentsParams,
  ListPaymentsResult,
  ListPeersResult,
  NewInvoiceParams,
  NewInvoiceResult,
  OpenChannelParams,
  OpenChannelResult,
  ParseInvoiceResult,
  SendPaymentParams,
} from "./types";

interface JsonRpcResponse<T> {
  jsonrpc: "2.0";
  id: number;
  result?: T;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

export interface FiberRpcClientOptions extends FiberNodeEndpointConfig {
  fetchImpl?: typeof fetch;
}

export class FiberRpcClient {
  private readonly rpcUrl: string;
  private readonly authToken?: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;
  private nextId = 1;

  constructor(options: FiberRpcClientOptions) {
    if (typeof window !== "undefined") {
      throw new FiberServiceError(
        "BROWSER_FORBIDDEN",
        "FiberRpcClient cannot be instantiated in browser code.",
        "Payment service is only available on the server."
      );
    }
    this.rpcUrl = options.rpcUrl;
    this.authToken = options.authToken;
    this.timeoutMs = options.timeoutMs;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async call<TResult>(method: string, params: unknown[] = []): Promise<TResult> {
    const id = this.nextId++;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (this.authToken) {
      headers.Authorization = `Bearer ${this.authToken}`;
    }

    let response: Response;
    try {
      response = await this.fetchImpl(this.rpcUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({
          jsonrpc: "2.0",
          id,
          method,
          params,
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      if (
        error instanceof Error &&
        (error.name === "TimeoutError" || error.name === "AbortError")
      ) {
        throw new FiberServiceError(
          "RPC_TIMEOUT",
          `Fiber RPC "${method}" timed out after ${this.timeoutMs}ms`,
          "Payment service timed out. Please check connectivity and try again.",
          { cause: error }
        );
      }

      throw new FiberServiceError(
        "NODE_UNREACHABLE",
        `Failed to connect to Fiber RPC for "${method}": ${
          error instanceof Error ? error.message : String(error)
        }`,
        "Payment service is currently unreachable.",
        { cause: error }
      );
    }

    if (response.status === 401 || response.status === 403) {
      throw new FiberServiceError(
        "UNAUTHORIZED",
        `Fiber RPC "${method}" returned HTTP ${response.status}`,
        "Payment node authorization failed."
      );
    }

    if (!response.ok) {
      throw new FiberServiceError(
        "RPC_ERROR",
        `Fiber RPC "${method}" failed with HTTP ${response.status}`,
        "Payment service returned an unexpected error."
      );
    }

    let payload: JsonRpcResponse<TResult>;
    try {
      payload = (await response.json()) as JsonRpcResponse<TResult>;
    } catch (error) {
      throw new FiberServiceError(
        "RPC_ERROR",
        `Invalid JSON returned by Fiber RPC "${method}"`,
        "Received an invalid response from the payment node.",
        { cause: error }
      );
    }

    if (payload.error) {
      throw classifyFiberRpcError(
        payload.error.message,
        payload.error.code,
        payload.error.data
      );
    }

    if (payload.result === undefined) {
      throw new FiberServiceError(
        "RPC_ERROR",
        `Fiber RPC "${method}" returned neither result nor error`,
        "Payment service returned an empty response."
      );
    }

    return payload.result;
  }

  nodeInfo(): Promise<FiberNodeInfo> {
    return this.call<FiberNodeInfo>("node_info", []);
  }

  listPeers(): Promise<ListPeersResult> {
    return this.call<ListPeersResult>("list_peers", []);
  }

  connectPeer(address: string, save?: boolean): Promise<null> {
    return this.call<null>("connect_peer", [
      save !== undefined ? { address, save } : { address },
    ]);
  }

  listChannels(params: ListChannelsParams = {}): Promise<ListChannelsResult> {
    return this.call<ListChannelsResult>("list_channels", [params]);
  }

  openChannel(params: OpenChannelParams): Promise<OpenChannelResult> {
    return this.call<OpenChannelResult>("open_channel", [params]);
  }

  newInvoice(params: NewInvoiceParams): Promise<NewInvoiceResult> {
    return this.call<NewInvoiceResult>("new_invoice", [params]);
  }

  parseInvoice(invoice: string): Promise<ParseInvoiceResult> {
    return this.call<ParseInvoiceResult>("parse_invoice", [{ invoice }]);
  }

  getInvoice(paymentHash: string): Promise<GetInvoiceResult> {
    return this.call<GetInvoiceResult>("get_invoice", [
      { payment_hash: normalizeHash256(paymentHash) },
    ]);
  }

  cancelInvoice(paymentHash: string): Promise<GetInvoiceResult> {
    return this.call<GetInvoiceResult>("cancel_invoice", [
      { payment_hash: normalizeHash256(paymentHash) },
    ]);
  }

  sendPayment(params: SendPaymentParams): Promise<FiberPaymentResult> {
    return this.call<FiberPaymentResult>("send_payment", [params]);
  }

  getPayment(paymentHash: string): Promise<FiberPaymentResult> {
    return this.call<FiberPaymentResult>("get_payment", [
      { payment_hash: normalizeHash256(paymentHash) },
    ]);
  }

  listPayments(params: ListPaymentsParams = {}): Promise<ListPaymentsResult> {
    return this.call<ListPaymentsResult>("list_payments", [params]);
  }
}

export function getPayeeFiberClient(): FiberRpcClient {
  const config = getFiberConfig();
  return new FiberRpcClient(config.payee);
}

export function getPayerFiberClient(): FiberRpcClient {
  const config = getFiberConfig();
  return new FiberRpcClient(config.payer);
}
