"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateDbManagerTypes = generateDbManagerTypes;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_crypto_1 = __importDefault(require("node:crypto"));
const constants_1 = require("../utils/constants");
const file_handler_1 = require("../utils/file-handler");
const DEFAULT_FILE_NAME = "types.ts";
function emitAggregateMaps(tables) {
    const rows = tables
        .map((t) => `  ${safeProp(t.name)}: Row_${safeType(t.name)};`)
        .join("\n");
    const inserts = tables
        .map((t) => `  ${safeProp(t.name)}: Insert_${safeType(t.name)};`)
        .join("\n");
    const updates = tables
        .map((t) => `  ${safeProp(t.name)}: Update_${safeType(t.name)};`)
        .join("\n");
    const deletes = tables
        .map((t) => `  ${safeProp(t.name)}: Delete_${safeType(t.name)};`)
        .join("\n");
    const pks = tables
        .map((t) => `  ${safeProp(t.name)}: PK_${safeType(t.name)};`)
        .join("\n");
    const rels = tables
        .map((t) => `  ${safeProp(t.name)}: Relations_${safeType(t.name)};`)
        .join("\n");
    return [
        `export type Row = {\n${rows}\n};`,
        `export type Insert = {\n${inserts}\n};`,
        `export type Update = {\n${updates}\n};`,
        `export type Delete = {\n${deletes}\n};`,
        `export type PK = {\n${pks}\n};`,
        `export type Relations = {\n${rels}\n};`,
    ].join("\n\n");
}
function generateDbManagerTypes(schema, opts = {}) {
    const { outDir = `${constants_1.ADMIN_DIR_NAME}`, fileName = DEFAULT_FILE_NAME, banner, customizations, skipIfUnchanged = true, } = opts;
    const rootDir = (0, file_handler_1.findProjectRoot)();
    const outputDir = node_path_1.default.resolve(rootDir, outDir);
    node_fs_1.default.mkdirSync(outputDir, { recursive: true });
    const filePath = node_path_1.default.join(outputDir, fileName);
    const contents = render(schema, { banner, customizations });
    if (skipIfUnchanged && node_fs_1.default.existsSync(filePath)) {
        const old = node_fs_1.default.readFileSync(filePath, "utf-8");
        const same = sha(stripTsHeader(old)) === sha(stripTsHeader(contents));
        if (same)
            return { filePath, written: false };
    }
    node_fs_1.default.writeFileSync(filePath, contents, "utf-8");
    generateGlobalTypes(outputDir, fileName);
    console.log("Global types generated");
    return { filePath, written: true };
}
/* ------------------------------------------------------------------------ */
function generateGlobalTypes(outputDir, fileName) {
    const dts = `
// AUTO-GENERATED — DO NOT EDIT.
// Augments the Registered* seams from @sentrodb/connector-node-types so
// DBManagerSchema.TableName narrows to this project's tables. The seams live
// in the package's global-schema-base.d.ts and merge via interface declaration.

import type * as T from "./${fileName?.replace(/\.ts$/, "") ?? "types"}";

declare global {
  namespace DBManagerSchema {
    interface RegisteredRows extends T.Row {}
    interface RegisteredColumns extends T.Columns {}
    interface RegisteredInserts extends T.Insert {}
    interface RegisteredUpdates extends T.Update {}
    interface RegisteredDeletes extends T.Delete {}
    interface RegisteredPKs extends T.PK {}
  }
}

export {};
`.trimStart();
    const dtsFile = node_path_1.default.join(outputDir, "global.d.ts");
    node_fs_1.default.writeFileSync(dtsFile, dts, "utf-8");
}
function render(schema, ctx) {
    const now = new Date().toISOString();
    const header = [
        "/**",
        " * AUTO-GENERATED FILE — DO NOT EDIT.",
        ` * Generated at: ${now}`,
        ` * Schema hash: ${sha(JSON.stringify(schema))}`,
        ...(ctx.banner
            ? [" *", ...ctx.banner.split("\n").map((l) => ` * ${l}`)]
            : []),
        " */",
        "",
    ].join("\n");
    const tables = schema.tables ?? [];
    const tableNames = [...new Set(tables.map((t) => t.name))].sort();
    const tableUnion = emitUnion("TableName", tableNames);
    const columnsByTable = emitColumnsByTable(tables);
    // Enums: emit a union type per enum column: Enum_<Table>_<Column>
    const enumBlocks = emitEnumsFromColumns(tables);
    // Per-table Row/Insert/Update + PK + Relations
    const perTable = tables.map((t) => emitTableBlock(t, tables)).join("\n\n");
    // Helpers derived from customizations.json (optional)
    const customHelpers = ctx.customizations
        ? emitCustomizationHelpers(ctx.customizations)
        : "// No customization helpers (none provided)";
    const aggregateMaps = emitAggregateMaps(tables);
    return [
        header,
        `export type Engine = 'postgres' | 'mysql' | 'mssql';`,
        "",
        tableUnion,
        "",
        columnsByTable,
        "",
        enumBlocks || "// No enum columns detected",
        "",
        perTable,
        "",
        aggregateMaps,
        "",
        customHelpers,
        "",
        "// End of generated types.",
        "",
    ].join("\n");
}
/* -------------------------------- Emitters ------------------------------- */
function emitUnion(name, values) {
    if (!values.length)
        return `export type ${name} = never;`;
    return `export type ${name} =\n${values
        .map((v) => `  | ${JSON.stringify(v)}`)
        .join("\n")};`;
}
function emitColumnsByTable(tables) {
    const body = tables
        .map((t) => {
        const cols = dedupeColumns(t.columns).map((c) => JSON.stringify(c.name)).join(" | ") || "never";
        return `  ${safeProp(t.name)}: ${cols};`;
    })
        .join("\n");
    return `export type Columns = {\n${body}\n};\n\nexport type ColumnsByTable = Columns;`;
}
function dedupeColumns(columns) {
    const seen = new Set();
    const out = [];
    for (const c of columns) {
        if (seen.has(c.name))
            continue;
        seen.add(c.name);
        out.push(c);
    }
    return out;
}
function emitEnumsFromColumns(tables) {
    const blocks = [];
    for (const t of tables) {
        for (const c of t.columns) {
            if (c.enum_values && c.enum_values.length) {
                const tn = safeType(t.name);
                const cn = safeType(c.name);
                const union = c.enum_values.map((v) => JSON.stringify(v)).join(" | ");
                blocks.push(`export type Enum_${tn}_${cn} = ${union};`);
            }
        }
    }
    return blocks.join("\n");
}
function emitTableBlock(table, allTables) {
    const T = safeType(table.name);
    // Row
    const rowBody = table.columns
        .map((c) => `  ${safeProp(c.name)}: ${tsTypeForColumnInTable(table.name, c)};`)
        .join("\n");
    const row = `export type Row_${T} = {\n${rowBody}\n};`;
    // Insert (omit generated; required if NOT NULL and no default)
    const insertBody = table.columns
        .filter((c) => !isGenerated(c))
        .map((c) => {
        const required = isNotNull(c) && !hasDefault(c);
        return `  ${safeProp(c.name)}${required ? "" : "?"}: ${tsTypeForColumnInTable(table.name, c)};`;
    })
        .join("\n");
    const insert = `export type Insert_${T} = {\n${insertBody}\n};`;
    // Update (all optional; enforce PK in handlers if you want)
    const updateBody = table.columns
        .map((c) => `  ${safeProp(c.name)}?: ${tsTypeForColumnInTable(table.name, c)};`)
        .join("\n");
    const update = `export type Update_${T} = {\n${updateBody}\n};`;
    const deleteBody = table.columns
        .map((c) => `  ${safeProp(c.name)}?: ${tsTypeForColumnInTable(table.name, c)};`)
        .join("\n");
    const deleteType = `export type Delete_${T} = {\n${deleteBody}\n};`;
    const pkCols = getPrimaryKeyColumns(table);
    const pk = pkCols.length > 0
        ? `export type PK_${T} = ${pkCols
            .map((c) => JSON.stringify(c))
            .join(" | ")};`
        : `export type PK_${T} = never;`;
    // Relations: from constraints where reference != null
    const fkEntries = (table.constraints ?? [])
        .filter((k) => k.reference && k.reference.table && k.reference.column)
        .map((k) => `  ${safeProp(k.column)}: { refTable: ${JSON.stringify(k.reference.table)}; refColumn: ${JSON.stringify(k.reference.column)}; onUpdate: ${JSON.stringify(k.onUpdate)}; onDelete: ${JSON.stringify(k.onDelete)}; relationshipType: ${JSON.stringify(k.relationshipType)}; isUnique: ${JSON.stringify(k.isUnique)} };`);
    const rel = fkEntries.length > 0
        ? `export type Relations_${T} = {\n${fkEntries.join("\n")}\n};`
        : `export type Relations_${T} = Record<string, never>;`;
    return [row, insert, update, deleteType, pk, rel].join("\n\n");
}
function emitCustomizationHelpers(customizations) {
    // Hidden tables
    const hidden = customizations
        .filter((t) => t.customization && t.customization.isVisible === false)
        .map((t) => JSON.stringify(t.name));
    const hiddenBlock = hidden.length
        ? `export type HiddenTables = ${hidden.join(" | ")};`
        : `export type HiddenTables = never;`;
    // Readonly columns per table
    const perTableBlocks = [];
    for (const t of customizations) {
        const readOnlyCols = t.columns
            ?.filter((c) => c.customization?.readOnly)
            ?.map((c) => JSON.stringify(c.name)) ?? [];
        const tn = safeType(t.name);
        perTableBlocks.push(`export type ReadonlyColumns_${tn} = ${readOnlyCols.length ? readOnlyCols.join(" | ") : "never"};`);
    }
    return [hiddenBlock, ...perTableBlocks].join("\n");
}
/* --------------------------------- Rules --------------------------------- */
function tsTypeForColumnInTable(tableName, col) {
    const t = (col.type || "").toLowerCase();
    // Base SQL → TS mapping (extend as you like)
    let base;
    if (t.includes("int") || t === "serial" || t === "bigserial")
        base = "number";
    else if (t.includes("decimal") ||
        t.includes("numeric") ||
        t.includes("money"))
        base = "number";
    else if (t.includes("float") || t.includes("double") || t.includes("real"))
        base = "number";
    else if (t.includes("bool"))
        base = "boolean";
    else if (t.includes("json"))
        base = "unknown";
    else if (t.includes("date") || t.includes("time"))
        base = "string";
    else if (t.includes("uuid"))
        base = "string";
    else if (t.includes("char") || t.includes("text"))
        base = "string";
    else if (t.includes("binary") || t.includes("blob") || t.includes("bytea"))
        base = "string";
    else
        base = "unknown";
    // If this column has enum_values, **use the specific enum type**
    if (col.enum_values && col.enum_values.length) {
        const tn = safeType(tableName);
        const cn = safeType(col.name);
        base = `Enum_${tn}_${cn}`;
    }
    // Nullability (your shape: nullable=true means it can be null)
    return col.nullable ? `${base} | null` : base;
}
function enumRefForColumn(col) {
    // Type name: Enum_<Table>_<Column> — table name must be provided by caller; since we don't have it here,
    // we'll bake column-specific enums in emitEnumsFromColumns() with names that include table/column.
    // Here we just return a safe placeholder that matches the emitted name. We need the table name context,
    // so we’ll compute it in emitTableBlock instead. Workaround: we return "string" here and let enums be informational.
    // --- Alternative ---
    // For accurate refs, we resolve in emitTableBlock; so this function is unused there.
    return "string";
}
function isGenerated(col) {
    // generatedType is "none" (not empty) for ordinary columns
    const generatedType = (col.generatedType ?? "").trim();
    return (!!col.autoincrement ||
        !!col.isGenerated ||
        (generatedType !== "" && generatedType !== "none"));
}
function hasDefault(col) {
    return col.default !== null && col.default !== undefined;
}
function isNotNull(col) {
    // your interface: nullable: boolean (true means nullable)
    return !col.nullable;
}
function getPrimaryKeyColumns(table) {
    const idx = (table.indexes ?? []).find((i) => i.is_primary);
    if (idx?.columns?.length)
        return idx.columns;
    // fallback: some DBs mark per column
    const byCol = table.columns
        .filter((c) => truthy(c.primary_key))
        .map((c) => c.name);
    return byCol;
}
function truthy(v) {
    return !!v && String(v).toLowerCase() !== "false" && String(v) !== "0";
}
/* --------------------------------- Utils --------------------------------- */
function safeProp(name) {
    return /^[A-Za-z_]\w*$/.test(name) ? name : JSON.stringify(name);
}
function safeType(name) {
    return name
        .replace(/[^A-Za-z0-9]+/g, " ")
        .split(" ")
        .filter(Boolean)
        .map((s) => s[0].toUpperCase() + s.slice(1))
        .join("");
}
function sha(s) {
    return node_crypto_1.default.createHash("sha256").update(s).digest("hex");
}
function stripTsHeader(s) {
    return s.replace(/Generated at: .*?\n/, "Generated at: <redacted>\n");
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidHlwZXMuZ2VuZXJhdG9yLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiLi4vLi4vLi4vc3JjL2luYy9nZW5lcmF0b3JzL3R5cGVzLmdlbmVyYXRvci50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7OztBQXVEQSx3REErQkM7QUF0RkQsc0RBQXlCO0FBQ3pCLDBEQUE2QjtBQUM3Qiw4REFBaUM7QUFRakMsa0RBQW9EO0FBQ3BELHdEQUF3RDtBQVl4RCxNQUFNLGlCQUFpQixHQUFHLFVBQVUsQ0FBQztBQUVyQyxTQUFTLGlCQUFpQixDQUFDLE1BQWU7SUFDeEMsTUFBTSxJQUFJLEdBQUcsTUFBTTtTQUNoQixHQUFHLENBQUMsQ0FBQyxDQUFDLEVBQUUsRUFBRSxDQUFDLEtBQUssUUFBUSxDQUFDLENBQUMsQ0FBQyxJQUFJLENBQUMsU0FBUyxRQUFRLENBQUMsQ0FBQyxDQUFDLElBQUksQ0FBQyxHQUFHLENBQUM7U0FDN0QsSUFBSSxDQUFDLElBQUksQ0FBQyxDQUFDO0lBQ2QsTUFBTSxPQUFPLEdBQUcsTUFBTTtTQUNuQixHQUFHLENBQUMsQ0FBQyxDQUFDLEVBQUUsRUFBRSxDQUFDLEtBQUssUUFBUSxDQUFDLENBQUMsQ0FBQyxJQUFJLENBQUMsWUFBWSxRQUFRLENBQUMsQ0FBQyxDQUFDLElBQUksQ0FBQyxHQUFHLENBQUM7U0FDaEUsSUFBSSxDQUFDLElBQUksQ0FBQyxDQUFDO0lBQ2QsTUFBTSxPQUFPLEdBQUcsTUFBTTtTQUNuQixHQUFHLENBQUMsQ0FBQyxDQUFDLEVBQUUsRUFBRSxDQUFDLEtBQUssUUFBUSxDQUFDLENBQUMsQ0FBQyxJQUFJLENBQUMsWUFBWSxRQUFRLENBQUMsQ0FBQyxDQUFDLElBQUksQ0FBQyxHQUFHLENBQUM7U0FDaEUsSUFBSSxDQUFDLElBQUksQ0FBQyxDQUFDO0lBQ2QsTUFBTSxPQUFPLEdBQUcsTUFBTTtTQUNuQixHQUFHLENBQUMsQ0FBQyxDQUFDLEVBQUUsRUFBRSxDQUFDLEtBQUssUUFBUSxDQUFDLENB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