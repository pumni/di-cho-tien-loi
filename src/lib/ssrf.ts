import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { env } from "@/lib/env";

export class UnsafeUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeUrlError";
  }
}

export interface OutboundUrlOptions {
  allowPrivate?: boolean;
  timeoutMs?: number;
  maxBytes?: number;
}

export interface SafeHttpRequestOptions extends OutboundUrlOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs: number;
  maxBytes?: number;
}

export interface SafeHttpResponse {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: string;
}

export interface ResolvedTarget {
  url: URL;
  hostname: string;
  address: string;
  family: 4 | 6;
}

const ALWAYS_BLOCKED_HOSTNAMES = new Set([
  "metadata.google.internal",
  "metadata.goog",
  "instance-data",
  "metadata",
]);

const ALWAYS_BLOCKED_IPV4 = new Set([
  "169.254.169.254", // AWS / GCP / Azure / OpenStack metadata
  "169.254.170.2", // AWS ECS task metadata
  "100.100.100.200", // Alibaba Cloud metadata
  "168.63.129.16", // Azure WireServer / platform
]);

const ALWAYS_BLOCKED_IPV6 = ["fd00:ec2::254"]; // AWS IMDS IPv6

function stripBrackets(hostname: string): string {
  return hostname.startsWith("[") && hostname.endsWith("]") ? hostname.slice(1, -1) : hostname;
}

function parseIpv4Octets(ip: string): number[] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return nums;
}

function isBlockedIpv4(ip: string, allowPrivate: boolean): boolean {
  if (ALWAYS_BLOCKED_IPV4.has(ip)) return true;
  const octets = parseIpv4Octets(ip);
  if (!octets) return true;
  const [a, b, c] = octets;

  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return !allowPrivate; // RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 127) return !allowPrivate; // loopback
  if (a === 169 && b === 254) return true; // link-local
  if (a === 172 && b >= 16 && b <= 31) return !allowPrivate; // RFC1918
  if (a === 192 && b === 0 && c === 0) return true; // IETF protocol assignments
  if (a === 192 && b === 0 && c === 2) return true; // TEST-NET-1
  if (a === 192 && b === 168) return !allowPrivate; // RFC1918
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast + reserved + broadcast
  return false;
}

function parseIpv6Groups(ip: string): number[] | null {
  if (ip.includes("%")) return null;
  let address = ip.toLowerCase();

  // Tail dạng IPv4 nhúng (vd ::ffff:127.0.0.1)
  const lastColon = address.lastIndexOf(":");
  const lastPart = address.slice(lastColon + 1);
  if (lastPart.includes(".")) {
    if (!net.isIPv4(lastPart)) return null;
    const octets = parseIpv4Octets(lastPart);
    if (!octets) return null;
    const high = ((octets[0] << 8) | octets[1]).toString(16);
    const low = ((octets[2] << 8) | octets[3]).toString(16);
    address = `${address.slice(0, lastColon)}:${high}:${low}`;
  }

  const firstDouble = address.indexOf("::");
  if (firstDouble !== -1 && address.indexOf("::", firstDouble + 2) !== -1) return null;

  let head: string[];
  let tail: string[];
  if (firstDouble !== -1) {
    const left = address.slice(0, firstDouble);
    const right = address.slice(firstDouble + 2);
    head = left ? left.split(":") : [];
    tail = right ? right.split(":") : [];
  } else {
    head = address.split(":");
    tail = [];
  }

  const toNum = (part: string): number => {
    if (!/^[0-9a-f]{1,4}$/.test(part)) return Number.NaN;
    return Number.parseInt(part, 16);
  };
  const headNums = head.map(toNum);
  const tailNums = tail.map(toNum);
  if ([...headNums, ...tailNums].some(Number.isNaN)) return null;

  const total = head.length + tail.length;
  if (firstDouble === -1) {
    return total === 8 ? headNums : null;
  }
  if (total >= 8) return null;
  return [...headNums, ...new Array<number>(8 - total).fill(0), ...tailNums];
}

function ipv4FromBytes(bytes: number[]): string {
  return bytes.join(".");
}

function isBlockedIpv6(ip: string, allowPrivate: boolean): boolean {
  const normalized = ip.toLowerCase();
  if (ALWAYS_BLOCKED_IPV6.includes(normalized)) return true;
  const groups = parseIpv6Groups(normalized);
  if (!groups) return true;
  // Catch alternate textual encodings of the AWS IPv6 metadata endpoint too.
  if (
    groups[0] === 0xfd00 &&
    groups[1] === 0x0ec2 &&
    groups.slice(2, 7).every((group) => group === 0) &&
    groups[7] === 0x0254
  ) {
    return true;
  }
  const bytes: number[] = [];
  for (const group of groups) {
    bytes.push((group >> 8) & 0xff, group & 0xff);
  }

  const allZero = groups.every((g) => g === 0);
  if (allZero) return true; // ::

  const isLoopback = groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1;
  if (isLoopback) return !allowPrivate; // ::1

  // IPv4-mapped ::ffff:a.b.c.d
  const isMapped =
    bytes.slice(0, 10).every((b) => b === 0) && bytes[10] === 0xff && bytes[11] === 0xff;
  if (isMapped) return isBlockedIpv4(ipv4FromBytes(bytes.slice(12)), allowPrivate);

  // IPv4-compatible (deprecated) ::a.b.c.d
  const isV4Compatible = bytes.slice(0, 12).every((b) => b === 0);
  if (isV4Compatible) return isBlockedIpv4(ipv4FromBytes(bytes.slice(12)), allowPrivate);

  // NAT64 64:ff9b::/96
  const isNat64 =
    groups[0] === 0x0064 && groups[1] === 0xff9b && groups.slice(2, 6).every((g) => g === 0);
  if (isNat64) return isBlockedIpv4(ipv4FromBytes(bytes.slice(12)), allowPrivate);

  // 6to4 2002::/16 -> IPv4 nhúng ở bytes 2..5
  if (groups[0] === 0x2002) {
    return isBlockedIpv4(ipv4FromBytes(bytes.slice(2, 6)), allowPrivate);
  }

  // Teredo 2001:0000::/32
  if (groups[0] === 0x2001 && groups[1] === 0x0000) return true;

  if ((groups[0] & 0xffc0) === 0xfe80) return true; // link-local fe80::/10
  if ((groups[0] & 0xffc0) === 0xfec0) return true; // site-local (deprecated)
  if ((groups[0] & 0xff00) === 0xff00) return true; // multicast
  if ((groups[0] & 0xfe00) === 0xfc00) return !allowPrivate; // ULA fc00::/7
  if (groups[0] === 0x2001 && groups[1] === 0x0db8) return true; // documentation

  return false;
}

/** Trả về true nếu IP thuộc dải nội bộ/đặc biệt không được gọi ra ngoài. */
export function isBlockedIp(rawIp: string, allowPrivate = false): boolean {
  const ip = stripBrackets(rawIp.trim());
  if (net.isIPv4(ip)) return isBlockedIpv4(ip, allowPrivate);
  if (net.isIPv6(ip)) return isBlockedIpv6(ip, allowPrivate);
  return true;
}

function isPrivateHostname(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  );
}

function isAlwaysBlockedHostname(hostname: string): boolean {
  return ALWAYS_BLOCKED_HOSTNAMES.has(hostname);
}

export function validateOutboundUrl(rawUrl: string, options: OutboundUrlOptions = {}): URL {
  const allowPrivate = options.allowPrivate ?? env.AI_ALLOW_PRIVATE_ENDPOINTS;
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    throw new UnsafeUrlError("URL không hợp lệ.");
  }

  if (url.username || url.password) {
    throw new UnsafeUrlError("URL không được chứa thông tin đăng nhập.");
  }
  if (url.protocol !== "https:" && !(allowPrivate && url.protocol === "http:")) {
    throw new UnsafeUrlError("Chỉ chấp nhận URL HTTPS.");
  }
  url.hash = "";

  const hostname = stripBrackets(url.hostname).toLowerCase();
  if (!hostname) throw new UnsafeUrlError("URL thiếu tên miền.");
  if (isAlwaysBlockedHostname(hostname)) {
    throw new UnsafeUrlError("Tên miền đích bị chặn vì lý do an toàn.");
  }
  if (!allowPrivate && isPrivateHostname(hostname)) {
    throw new UnsafeUrlError("Không được phép gọi địa chỉ nội bộ.");
  }
  if (!allowPrivate && url.port && url.port !== "443") {
    throw new UnsafeUrlError("Chỉ chấp nhận cổng HTTPS mặc định.");
  }
  if (net.isIP(hostname) && isBlockedIp(hostname, allowPrivate)) {
    throw new UnsafeUrlError("Địa chỉ IP đích bị chặn.");
  }
  return url;
}

/**
 * Phân giải DNS rồi kiểm tra toàn bộ địa chỉ; trả về đúng IP sẽ được ghim khi kết nối
 * để chống DNS rebinding.
 */
export async function resolveAndValidateTarget(
  rawUrl: string,
  options: OutboundUrlOptions = {}
): Promise<ResolvedTarget> {
  const allowPrivate = options.allowPrivate ?? env.AI_ALLOW_PRIVATE_ENDPOINTS;
  const url = validateOutboundUrl(rawUrl, { allowPrivate });
  const hostname = stripBrackets(url.hostname).toLowerCase();

  if (net.isIP(hostname)) {
    if (isBlockedIp(hostname, allowPrivate)) {
      throw new UnsafeUrlError("Địa chỉ IP đích bị chặn.");
    }
    return { url, hostname, address: hostname, family: net.isIP(hostname) as 4 | 6 };
  }

  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new UnsafeUrlError("Không thể phân giải tên miền của nhà cung cấp.");
  }
  if (addresses.length === 0) {
    throw new UnsafeUrlError("Tên miền của nhà cung cấp không có bản ghi địa chỉ.");
  }
  for (const entry of addresses) {
    if (isBlockedIp(entry.address, allowPrivate)) {
      throw new UnsafeUrlError("Tên miền trỏ tới địa chỉ bị chặn.");
    }
  }
  const chosen = addresses.find((entry) => entry.family === 4) ?? addresses[0];
  return {
    url,
    hostname,
    address: chosen.address,
    family: chosen.family as 4 | 6,
  };
}

/**
 * HTTP(S) request an toàn: chỉ kết nối tới IP đã kiểm tra, không tự động follow redirect,
 * giới hạn thời gian và kích thước phản hồi.
 */
export async function safeHttpRequest(
  rawUrl: string,
  options: SafeHttpRequestOptions
): Promise<SafeHttpResponse> {
  const deadline = Date.now() + options.timeoutMs;
  const target = await new Promise<ResolvedTarget>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("PROVIDER_TIMEOUT")), options.timeoutMs);
    resolveAndValidateTarget(rawUrl, options).then(
      (resolved) => {
        clearTimeout(timer);
        resolve(resolved);
      },
      (err: unknown) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
  const isHttps = target.url.protocol === "https:";
  const transport = isHttps ? https : http;
  const maxBytes = options.maxBytes ?? 512 * 1024;
  const port = target.url.port ? Number(target.url.port) : isHttps ? 443 : 80;

  return new Promise<SafeHttpResponse>((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      fn();
    };

    const req = transport.request(
      {
        hostname: target.address,
        port,
        path: `${target.url.pathname}${target.url.search}`,
        method: options.method ?? "GET",
        headers: {
          Accept: "application/json",
          "Accept-Encoding": "identity",
          Host: target.url.host,
          ...(options.body ? { "Content-Type": "application/json" } : {}),
          ...options.headers,
        },
        ...(isHttps && !net.isIP(target.hostname) ? { servername: target.hostname } : {}),
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.resume();
          finish(() => reject(new UnsafeUrlError("Redirect từ nhà cung cấp bị chặn.")));
          return;
        }
        const chunks: Buffer[] = [];
        let total = 0;
        res.on("data", (chunk: Buffer) => {
          total += chunk.length;
          if (total > maxBytes) {
            req.destroy();
            finish(() => reject(new UnsafeUrlError("Phản hồi từ nhà cung cấp quá lớn.")));
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () => {
          finish(() =>
            resolve({
              status,
              headers: res.headers,
              body: Buffer.concat(chunks).toString("utf8"),
            })
          );
        });
        res.on("error", (err) => finish(() => reject(err)));
      }
    );

    req.setTimeout(Math.max(1, deadline - Date.now()), () => {
      req.destroy();
      finish(() => reject(new Error("PROVIDER_TIMEOUT")));
    });
    req.on("error", (err) => finish(() => reject(err)));
    if (options.body) req.write(options.body);
    req.end();
  });
}
