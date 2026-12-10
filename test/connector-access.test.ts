import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import jwt from "jsonwebtoken";
import type { Context } from "koa";
import { requireJwtAuth } from "../src/inc/router/requireJwtAuth";

const secret = "local-test-secret";
const claims = { eid: "env", pid: "project", sub: "user" };
const token = jwt.sign(claims, secret, { expiresIn: 600 });
const originalFetch = globalThis.fetch;
const originalBase = process.env.SENTRO_ACCESS_API_URL;

async function read(value = token) {
  const ctx = {
    request: { headers: { authorization: "Bearer " + value } },
    state: {},
  } as unknown as Context;
  await requireJwtAuth(secret)(ctx, async () => { ctx.status = 200; });
  return ctx.status;
}

describe("live connector authorization", () => {
  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalBase === undefined) delete process.env.SENTRO_ACCESS_API_URL;
    else process.env.SENTRO_ACCESS_API_URL = originalBase;
  });

  it("rechecks the same token on the next request after cancellation", async () => {
    process.env.SENTRO_ACCESS_API_URL = "http://127.0.0.1:5360";
    let allowed = true;
    globalThis.fetch = async (url, options) => {
      assert.equal(String(url), "http://127.0.0.1:5360/client/access");
      assert.equal(options?.redirect, "error");
      assert.equal(new Headers(options?.headers).get("authorization"), "Bearer " + token);
      return allowed ? Response.json({ allowed, manage: false, capabilities: ["read"], allowedIps: null }) : new Response(null, { status: 403 });
    };
    assert.equal(await read(), 200);
    allowed = false;
    assert.equal(await read(), 403);
  });

  it("fails closed on an outage, redirect, or unexpected success body", async () => {
    globalThis.fetch = async () => { throw new Error("offline"); };
    assert.equal(await read(), 503);
    globalThis.fetch = async () => new Response(null, { status: 302 });
    assert.equal(await read(), 503);
    globalThis.fetch = async () => Response.json({});
    assert.equal(await read(), 503);
  });

  it("rejects invalid or expired tokens without contacting the API", async () => {
    let calls = 0;
    globalThis.fetch = async () => { calls++; return Response.json({ allowed: true }); };
    assert.equal(await read(jwt.sign(claims, "other", { expiresIn: 60 })), 401);
    assert.equal(await read(jwt.sign(claims, secret, { expiresIn: -1 })), 401);
    assert.equal(calls, 0);
  });
});
