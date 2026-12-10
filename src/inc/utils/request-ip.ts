import { isIP } from "node:net";

type HeaderValue = string | string[] | undefined;

type RequestLike = {
  headers?: Record<string, HeaderValue>;
  ip?: string;
  socket?: {
    remoteAddress?: string | null;
  };
};

export const normalizeIpAddress = (
  value: string | null | undefined,
): string | null => {
  if (!value) {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.startsWith("::ffff:")) {
    return normalizeIpAddress(trimmed.slice("::ffff:".length));
  }

  if (trimmed.startsWith("[")) {
    const bracketMatch = trimmed.match(/^\[([^\]]+)\](?::\d+)?$/);
    if (bracketMatch) {
      return normalizeIpAddress(bracketMatch[1]);
    }
  }

  const ipv4WithPortMatch = trimmed.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
  if (ipv4WithPortMatch) {
    return normalizeIpAddress(ipv4WithPortMatch[1]);
  }

  if (isIP(trimmed)) {
    return trimmed.toLowerCase();
  }

  return null;
};

export const getRequestIp = (request: RequestLike): string | null => {
  const peer = normalizeIpAddress(request.socket?.remoteAddress ?? request.ip);
  if (!peer) return null;
  // Only explicitly configured reverse proxies may supply the client address.
  const proxies = new Set((process.env.SENTRO_TRUSTED_PROXIES ?? '')
    .split(',').map(normalizeIpAddress).filter(Boolean));
  if (!proxies.has(peer)) return peer;
  const header = request.headers?.['x-forwarded-for'];
  const chain = (Array.isArray(header) ? header.join(',') : header ?? '').split(',');
  for (const value of chain.reverse()) {
    const address = normalizeIpAddress(value);
    if (!address) return null;
    if (!proxies.has(address)) return address;
  }
  return null;
};

export const isIpAllowed = (
  requestIp: string | null | undefined,
  allowedIps: string[] | undefined,
): boolean => {
  const normalizedRequestIp = normalizeIpAddress(requestIp);
  if (!normalizedRequestIp || !allowedIps?.length) {
    return false;
  }

  return allowedIps.some(
    (allowedIp) => normalizeIpAddress(allowedIp) === normalizedRequestIp,
  );
};
