import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, it } from "node:test";

const originalLog = console.log;
let file: string;

/** Load fresh singletons, like a new process would. */
function boot() {
  for (const key of Object.keys(require.cache)) {
    if (key.includes(`${path.sep}.test-dist${path.sep}src${path.sep}`)) delete require.cache[key];
  }
  const Connector = require("../src/inc/core/connector").default;
  const { ModelCustomizer } = require("../src/inc/customizers/modelCustomizer");
  const { CustomizationStore } = require("../src/inc/core/customizationStore");
  const { DynamicModelRoute } = require("../src/inc/models/BaseDynamicRoute");
  const connector = new Connector({ secretKey: "x", db: {} });
  connector.serverMounter.init = () => {};
  connector.serverMounter.schemaDetails = {
    tables: [{ name: "invoices", columns: [{ name: "id" }, { name: "status" }] }],
  };
  return { connector, ModelCustomizer, store: CustomizationStore.instance, DynamicModelRoute };
}

async function start(define?: (model: any) => void) {
  const app = boot();
  if (define) {
    app.connector.customize(() => {
      const model = new app.ModelCustomizer("invoices");
      define(model);
      return model;
    });
  }
  await app.connector.start();
  return app;
}

const saved = () => JSON.parse(fs.readFileSync(file, "utf-8"));
const table = (name: string) => saved().customizations.find((c: any) => c.name === name);
const slugs = () => table("invoices").customization.segments.map((s: any) => s.slug);
const uiSegment = (slug: string, order = 0) => ({
  id: `ui_${slug}`, slug, name: slug, conditions: [], visibility: "visible", order,
});
const write = (customizations: unknown[], webhooks: unknown[] = []) =>
  fs.writeFileSync(file, JSON.stringify({ customizations, webhooks }));

describe("customizations across restarts", () => {
  beforeEach(() => {
    console.log = () => {};
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sentrodb-store-"));
    fs.writeFileSync(path.join(dir, "package.json"), "{}");
    fs.mkdirSync(path.join(dir, ".admin"));
    file = path.join(dir, ".admin", "customizations.json");
    process.chdir(dir);
  });

  it("keeps UI segments, other tables and webhooks", async () => {
    write(
      [
        { name: "invoices", columns: [], customization: { icon: "receipt", segments: [uiSegment("mine")] } },
        { name: "orders", columns: [], customization: { rename: "My orders", segments: [uiSegment("open")] } },
      ],
      [{ id: "w1", createdAt: 0, updatedAt: 0, triggers: [] }],
    );
    await start((m) => m.createSegment({ name: "Paid" }));

    assert.deepEqual(slugs(), ["paid", "mine"]);
    assert.equal(table("invoices").customization.icon, "receipt");
    assert.equal(table("orders").customization.rename, "My orders");
    assert.equal(table("orders").customization.segments.length, 1);
    assert.equal(saved().webhooks.length, 1);
  });

  it("lets code win over a saved segment with the same slug", async () => {
    write([{ name: "invoices", columns: [], customization: { segments: [{ ...uiSegment("paid"), name: "Edited", columns: ["id"] }] } }]);
    await start((m) => m.createSegment({ name: "Paid", columns: ["status"] }));

    const [segment, ...rest] = table("invoices").customization.segments;
    assert.equal(rest.length, 0);
    assert.equal(segment.name, "Paid");
    assert.deepEqual(segment.columns, ["status"]);
    assert.equal(segment.id, "ui_paid");
  });

  it("does not change the file when restarted with the same code", async () => {
    const define = (m: any) => {
      m.createSegment({ name: "Paid" });
      m.createSegment({ name: "Paid" });
      m.registerTableAction("sync", "Sync", () => {});
      m.registerDetailAction("send", "Send", () => {});
      m.addDisplayField("label", () => "");
      m.rename("Invoices");
    };
    await start(define);
    const first = fs.readFileSync(file, "utf-8");
    await start(define);

    assert.equal(fs.readFileSync(file, "utf-8"), first);
    assert.deepEqual(slugs(), ["paid", "paid-2"]);
    assert.equal(table("invoices").customization.tableActions.length, 1);
    assert.equal(table("invoices").columns.length, 2);
  });

  it("removes segments deleted from the code, even without a customizer", async () => {
    await start((m) => { m.createSegment({ name: "Old" }); m.createSegment({ name: "Paid" }); });
    await start((m) => m.createSegment({ name: "Paid" }));
    assert.deepEqual(slugs(), ["paid"]);
    await start();
    assert.deepEqual(slugs(), []);
  });

  it("follows the order in the code", async () => {
    await start((m) => { m.createSegment({ name: "A" }); m.createSegment({ name: "B" }); });
    await start((m) => { m.createSegment({ name: "B" }); m.createSegment({ name: "A" }); });
    assert.deepEqual(slugs(), ["b", "a"]);
  });

  it("still recognises code segments after a UI save that drops `source`", async () => {
    const app = await start((m) => m.createSegment({ name: "Paid" }));
    const segments = table("invoices").customization.segments.map(({ source, ...s }: any) => ({ ...s, name: "Edited", slug: "edited" }));
    await new app.DynamicModelRoute("invoices").addTableCustomization({
      request: { body: { segments: [...segments, { ...uiSegment("mine", 1), source: "code" }] } },
    });
    assert.deepEqual(slugs(), ["edited", "mine"]);

    await start((m) => m.createSegment({ name: "Paid" }));
    assert.deepEqual(slugs(), ["paid", "mine"]);
  });
});

process.on("exit", () => { console.log = originalLog; });
