import dns from "node:dns";
import https from "node:https";
import net from "node:net";

interface CachedHostIp {
  ip: string;
  expiresAt: number;
}

const HOST_IP_TTL_MS = 5 * 60 * 1000;
const PROBE_TIMEOUT_MS = 3500;
const REQUEST_TIMEOUT_MS = 20000;

const globalForSupabaseNet = globalThis as unknown as {
  __fareflowHostIpCache?: Map<string, CachedHostIp>;
  __fareflowHttpsAgent?: https.Agent;
};

const hostIpCache =
  globalForSupabaseNet.__fareflowHostIpCache ??
  new Map<string, CachedHostIp>();

if (!globalForSupabaseNet.__fareflowHostIpCache) {
  globalForSupabaseNet.__fareflowHostIpCache = hostIpCache;
}

/**
 * Probes all resolved IPv4 addresses for `hostname` in parallel and returns
 * whichever edge IP completes a TCP handshake first. This avoids 10s+ hangs
 * when one Cloudflare Anycast IP experiences packet loss on local ISP routes.
 */
function probeFastestIpv4(hostname: string, port = 443): Promise<string> {
  return new Promise((resolve, reject) => {
    dns.lookup(hostname, { all: true, family: 4 }, (err, addresses) => {
      if (err || !addresses || addresses.length === 0) {
        reject(err ?? new Error(`No IPv4 addresses resolved for ${hostname}`));
        return;
      }

      if (addresses.length === 1) {
        resolve(addresses[0].address);
        return;
      }

      let settled = false;
      let remaining = addresses.length;
      const sockets: net.Socket[] = [];

      for (const { address } of addresses) {
        const socket = net.createConnection({ host: address, port });
        sockets.push(socket);
        socket.setTimeout(PROBE_TIMEOUT_MS);

        socket.once("connect", () => {
          if (!settled) {
            settled = true;
            for (const s of sockets) s.destroy();
            resolve(address);
          }
        });

        const handleFailure = () => {
          socket.destroy();
          remaining -= 1;
          if (!settled && remaining === 0) {
            settled = true;
            resolve(addresses[0].address);
          }
        };

        socket.once("error", handleFailure);
        socket.once("timeout", handleFailure);
      }
    });
  });
}

function getHttpsAgent(): https.Agent {
  if (globalForSupabaseNet.__fareflowHttpsAgent) {
    return globalForSupabaseNet.__fareflowHttpsAgent;
  }

  const agent = new https.Agent({
    keepAlive: true,
    keepAliveMsecs: 30000,
    maxSockets: 16,
    timeout: REQUEST_TIMEOUT_MS,
    lookup(hostname, options, callback) {
      const wantsAll =
        typeof options === "object" && options !== null && options.all === true;

      const deliver = (ip: string) => {
        if (wantsAll) {
          (
            callback as (
              err: NodeJS.ErrnoException | null,
              addresses: dns.LookupAddress[]
            ) => void
          )(null, [{ address: ip, family: 4 }]);
        } else {
          (
            callback as (
              err: NodeJS.ErrnoException | null,
              address: string,
              family: number
            ) => void
          )(null, ip, 4);
        }
      };

      const now = performance.timeOrigin + performance.now();
      const cached = hostIpCache.get(hostname);
      if (cached && cached.expiresAt > now) {
        deliver(cached.ip);
        return;
      }

      probeFastestIpv4(hostname)
        .then((ip) => {
          hostIpCache.set(hostname, {
            ip,
            expiresAt: performance.timeOrigin + performance.now() + HOST_IP_TTL_MS,
          });
          deliver(ip);
        })
        .catch((err: NodeJS.ErrnoException) => {
          (callback as (err: NodeJS.ErrnoException | null) => void)(err);
        });
    },
  });

  globalForSupabaseNet.__fareflowHttpsAgent = agent;
  return agent;
}

async function readBodyBytes(
  body: BodyInit | null | undefined
): Promise<Buffer | undefined> {
  if (body == null) return undefined;
  if (typeof body === "string") return Buffer.from(body, "utf8");
  if (body instanceof URLSearchParams) return Buffer.from(body.toString(), "utf8");
  if (body instanceof ArrayBuffer) return Buffer.from(body);
  if (ArrayBuffer.isView(body)) {
    return Buffer.from(body.buffer, body.byteOffset, body.byteLength);
  }
  if (typeof Blob !== "undefined" && body instanceof Blob) {
    return Buffer.from(await body.arrayBuffer());
  }
  return Buffer.from(await new Response(body).arrayBuffer());
}

function executeHttpsRequest(
  url: URL,
  method: string,
  headers: Record<string, string>,
  bodyBuffer: Buffer | undefined,
  signal?: AbortSignal | null
): Promise<Response> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
      return;
    }

    const req = https.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port ? Number(url.port) : 443,
        path: `${url.pathname}${url.search}`,
        method,
        headers,
        servername: url.hostname,
        agent: getHttpsAgent(),
        timeout: REQUEST_TIMEOUT_MS,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer | string) => {
          chunks.push(
            typeof chunk === "string" ? Buffer.from(chunk) : chunk
          );
        });
        res.on("end", () => {
          const rawBody = Buffer.concat(chunks);
          const resHeaders = new Headers();
          for (const [key, value] of Object.entries(res.headers)) {
            if (Array.isArray(value)) {
              for (const item of value) {
                resHeaders.append(key, item);
              }
            } else if (typeof value === "string") {
              resHeaders.set(key, value);
            }
          }

          const status = res.statusCode ?? 200;
          const isNullBodyStatus =
            status === 101 || status === 204 || status === 205 || status === 304;

          resolve(
            new Response(isNullBodyStatus ? null : rawBody, {
              status,
              statusText: res.statusMessage ?? "",
              headers: resHeaders,
            })
          );
        });
        res.on("error", reject);
      }
    );

    const onAbort = () => {
      req.destroy(
        signal?.reason instanceof Error
          ? signal.reason
          : new DOMException("Aborted", "AbortError")
      );
    };

    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }

    req.once("close", () => {
      if (signal) {
        signal.removeEventListener("abort", onAbort);
      }
    });

    req.once("timeout", () => {
      const timeoutErr = new Error(
        `HTTPS request to ${url.hostname} timed out after ${REQUEST_TIMEOUT_MS}ms`
      ) as NodeJS.ErrnoException;
      timeoutErr.code = "ETIMEDOUT";
      req.destroy(timeoutErr);
    });

    req.once("error", reject);

    if (bodyBuffer && bodyBuffer.length > 0) {
      req.write(bodyBuffer);
    }
    req.end();
  });
}

/**
 * Drop-in server `fetch` for `@supabase/ssr` / `@supabase/supabase-js` that
 * probes reachable IPv4 Anycast edges, keeps TLS sockets alive, and retries
 * once on transient socket/connect failures.
 */
export async function supabaseServerFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const targetUrl =
    typeof input === "string"
      ? new URL(input)
      : input instanceof URL
        ? input
        : new URL(input.url);

  if (targetUrl.protocol !== "https:") {
    return fetch(input, init);
  }

  const method =
    init?.method ?? (input instanceof Request ? input.method : "GET");

  const mergedHeaders = new Headers(
    input instanceof Request ? input.headers : undefined
  );
  if (init?.headers) {
    const extra = new Headers(init.headers);
    extra.forEach((value, key) => {
      mergedHeaders.set(key, value);
    });
  }

  const bodySource =
    init?.body !== undefined
      ? init.body
      : input instanceof Request
        ? input.body
        : undefined;
  const bodyBuffer = await readBodyBytes(bodySource);

  if (bodyBuffer && !mergedHeaders.has("content-length")) {
    mergedHeaders.set("content-length", String(bodyBuffer.byteLength));
  }

  const plainHeaders: Record<string, string> = {};
  mergedHeaders.forEach((value, key) => {
    plainHeaders[key] = value;
  });

  const signal =
    init?.signal ?? (input instanceof Request ? input.signal : undefined);

  try {
    return await executeHttpsRequest(
      targetUrl,
      method,
      plainHeaders,
      bodyBuffer,
      signal
    );
  } catch (err) {
    // Evict cached IP on network/socket error and retry once on a fresh IP probe
    hostIpCache.delete(targetUrl.hostname);
    if (signal?.aborted) {
      throw err;
    }
    return executeHttpsRequest(
      targetUrl,
      method,
      plainHeaders,
      bodyBuffer,
      signal
    );
  }
}
