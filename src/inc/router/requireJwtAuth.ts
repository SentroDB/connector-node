import type { Middleware } from "koa";
import jwt from "jsonwebtoken";

import { getRequestIp, isIpAllowed } from "../utils/request-ip";

export interface AuthClaims {
  sub: string;
  email: string;
  roles: string[];
  pid: string;
  eid: string;
  allowedIps?: string[];
  iat: number;
  exp: number;
}

// The destination is set by the server operator, never by a request or JWT.
// Each protected request must see current billing and membership state.
async function checkAccess(token: string): Promise<number> {
  const base = new URL(process.env.SENTRO_ACCESS_API_URL ?? "https://api.sentrodb.com");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname);
  if (base.protocol !== "https:" && !(local && base.protocol === "http:")) {
    throw new Error("The access API requires HTTPS outside localhost");
  }
  const response = await fetch(new URL("/client/access", base), {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(4000),
  });
  if (response.status === 401 || response.status === 403) return response.status;
  if (response.status !== 200) return 503;
  const result = await response.json();
  return result?.allowed === true ? 200 : 503;
}

export const requireJwtAuth = (secretKey: string): Middleware => {
  return async (ctx, next) => {
    const [scheme, token] = (ctx.request.headers.authorization ?? "").split(" ");
    if (scheme !== "Bearer" || !token) {
      ctx.status = 401;
      ctx.body = { error: "unauthorized", reason: "missing" };
      return;
    }

    let claims: AuthClaims;
    try {
      const decoded = jwt.verify(token, secretKey, { algorithms: ["HS256"] });
      if (typeof decoded === "string" || typeof decoded.exp !== "number") {
        throw new Error("Invalid access token");
      }
      claims = decoded as AuthClaims;
    } catch (err) {
      const reason = err instanceof jwt.TokenExpiredError ? "expired" : "invalid";
      ctx.status = 401;
      ctx.body = { error: "unauthorized", reason };
      return;
    }
    if (claims.allowedIps?.length && !isIpAllowed(getRequestIp(ctx.req), claims.allowedIps)) {
      ctx.status = 403;
      ctx.body = { error: "forbidden", reason: "ip_not_allowed" };
      return;
    }

    const status = await checkAccess(token).catch(() => 503);
    if (status !== 200) {
      ctx.status = status;
      ctx.body = status === 503
        ? { error: "service_unavailable", reason: "access_check_failed" }
        : { error: status === 401 ? "unauthorized" : "forbidden", reason: "access_denied" };
      return;
    }

    ctx.state.auth = claims;
    await next();
  };
};
