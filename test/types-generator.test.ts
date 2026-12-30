import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import { generateDbManagerTypes } from "../src/inc/generators/types.generator";

const column = (name: string, overrides: Record<string, unknown> = {}) => ({
  name,
  type: "integer",
  nullable: false,
  default: null,
  primary_key: false,
  autoincrement: false,
  isGenerated: false,
  generatedType: "none",
  enum_values: [],
  ...overrides,
});

describe("generateDbManagerTypes", () => {
  it("omits only generated columns from Insert types", () => {
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "types-generator-"));
    try {
      const schema = {
        tables: [
          {
            name: "invoices",
            indexes: [],
            constraints: [],
            columns: [
              column("id", { autoincrement: true, isGenerated: true, generatedType: "sequence" }),
              column("subtotal"),
              column("quantity", { default: "1" }),
              column("note", { type: "text", nullable: true }),
              column("total", { isGenerated: true }),
            ],
          },
        ],
      };
      const { filePath } = generateDbManagerTypes(schema as any, { outDir });
      const contents = fs.readFileSync(filePath, "utf-8");
      const insert = /export type Insert_Invoices = \{\n([\s\S]*?)\n\};/.exec(contents)?.[1];

      // `note` is nullable, `quantity` has a default: both are optional
      assert.deepEqual(insert?.split("\n").map((line) => line.trim()), [
        "subtotal: number;",
        "quantity?: number;",
        "note?: string | null;",
      ]);
    } finally {
      fs.rmSync(outDir, { recursive: true, force: true });
    }
  });
});
