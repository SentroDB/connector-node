import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";

const originalLog = console.log;
const originalError = console.error;
let ModelCustomizer: any;
let DynamicModelRoute: any;
let calls: string[];

const call = async (kind: "Table" | "Record", body: Record<string, unknown>) => {
  const ctx: any = { status: 200, request: { body: { records: [{ id: 1 }], record: { id: 1 }, ...body }, query: {} } };
  const response = await new DynamicModelRoute("invoices")[`call${kind}Action`](ctx);
  return { status: ctx.status, response };
};

describe("segment actions", () => {
  before(() => {
    console.log = () => {};
    console.error = () => {};
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sentrodb-actions-"));
    fs.writeFileSync(path.join(dir, "package.json"), "{}");
    fs.mkdirSync(path.join(dir, ".admin"));
    process.chdir(dir);
    ({ ModelCustomizer } = require("../src/inc/customizers/modelCustomizer"));
    ({ DynamicModelRoute } = require("../src/inc/models/BaseDynamicRoute"));

    const model = new ModelCustomizer("invoices");
    const overdue = model.createSegment({ name: "Overdue" });
    model.addAction({ type: "table", id: "pay", label: "Pay", segment: overdue, callback: () => { calls.push("table"); } });
    model.addAction({ type: "detail", id: "pay", label: "Pay", segment: "overdue", callback: () => { calls.push("detail"); } });
    model.addAction({ type: "table", id: "old", label: "Old", segmentId: overdue.id, callback: () => { calls.push("old"); } });
    for (const type of ["table", "detail"]) {
      model.addAction({ type, id: "fail", label: "Fail", callback: async () => { throw new Error("Card declined"); } });
    }
  });
  beforeEach(() => { calls = []; });
  after(() => { console.log = originalLog; console.error = originalError; });

  it("runs an action scoped by segment object, slug or id", async () => {
    assert.equal((await call("Table", { actionId: "pay", segment: "overdue" })).response.success, true);
    assert.equal((await call("Record", { actionId: "pay", segment: "overdue" })).response.success, true);
    assert.equal((await call("Table", { actionId: "old", segment: "overdue" })).response.success, true);
    assert.deepEqual(calls, ["table", "detail", "old"]);
  });

  it("does not run a scoped action outside its segment", async () => {
    for (const kind of ["Table", "Record"] as const) {
      const { status, response } = await call(kind, { actionId: "pay" });
      assert.equal(status, 404);
      assert.equal(response.message, `${kind} Action not found`);
    }
    assert.deepEqual(calls, []);
  });

  it("reports a failing action with an error status and message", async () => {
    for (const kind of ["Table", "Record"] as const) {
      const { status, response } = await call(kind, { actionId: "fail" });
      assert.equal(status, 500);
      assert.equal(response.success, false);
      assert.equal(response.message, "Card declined");
    }
  });

  it("validates the answers and passes them to the callback", async () => {
    let received: unknown;
    const model = new ModelCustomizer("invoices");
    for (const type of ["table", "detail"]) {
      model.addAction({
        type, id: "status", label: "Change status",
        fields: [
          { name: "status", label: "New status", type: "select", required: true, options: [{ value: "paid", label: "Paid" }] },
          { name: "note", label: "Note", type: "text" },
        ],
        callback: (_r: unknown, _rows: unknown, _db: unknown, input: unknown) => { received = input; },
      });
    }
    for (const kind of ["Table", "Record"] as const) {
      received = undefined;
      for (const [input, message] of [
        [undefined, "New status is required"],
        [{ status: " " }, "New status is required"],
        [{ status: "void" }, "Invalid value for New status"],
        [{ status: ["paid"] }, "Invalid value for New status"],
      ]) {
        const { status, response } = await call(kind, { actionId: "status", input });
        assert.equal(status, 400);
        assert.equal(response.message, message);
      }
      assert.equal(received, undefined);

      const ok = await call(kind, { actionId: "status", input: { status: "paid", other: "x" } });
      assert.equal(ok.response.success, true);
      assert.deepEqual(received, { status: "paid" });
    }
  });

  it("rejects an unknown segment slug", () => {
    assert.throws(
      () => new ModelCustomizer("invoices").addAction({ type: "table", id: "x", label: "X", segment: "typo", callback: () => {} }),
      /no segment "typo"/,
    );
  });
});
