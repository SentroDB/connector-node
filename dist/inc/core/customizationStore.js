"use strict";
var __classPrivateFieldGet = (this && this.__classPrivateFieldGet) || function (receiver, state, kind, f) {
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a getter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot read private member from an object whose class did not declare it");
    return kind === "m" ? f : kind === "a" ? f.call(receiver) : f ? f.value : state.get(receiver);
};
var __classPrivateFieldSet = (this && this.__classPrivateFieldSet) || function (receiver, state, value, kind, f) {
    if (kind === "m") throw new TypeError("Private method is not writable");
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a setter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot write private member to an object whose class did not declare it");
    return (kind === "a" ? f.call(receiver, value) : f ? f.value = value : state.set(receiver, value)), value;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
var _a, _CustomizationStore_CustomizationStore;
Object.defineProperty(exports, "__esModule", { value: true });
exports.CustomizationStore = void 0;
const constants_1 = require("../utils/constants");
const path_1 = __importDefault(require("path"));
const graceful_fs_1 = __importDefault(require("graceful-fs"));
const types_generator_1 = require("../generators/types.generator");
const serverMounter_1 = __importDefault(require("./serverMounter"));
const file_handler_1 = require("../utils/file-handler");
class CustomizationStore {
    constructor() {
        this.customizations = [];
        this.webhooks = [];
        this.serverMounter = serverMounter_1.default.instance;
    }
    static get instance() {
        if (!__classPrivateFieldGet(this, _a, "f", _CustomizationStore_CustomizationStore)) {
            __classPrivateFieldSet(this, _a, new _a(), "f", _CustomizationStore_CustomizationStore);
        }
        return __classPrivateFieldGet(this, _a, "f", _CustomizationStore_CustomizationStore);
    }
    load() {
        const data = this.readFile();
        this.customizations = data.customizations;
        this.webhooks = data.webhooks;
    }
    readFile() {
        const rootDir = (0, file_handler_1.findProjectRoot)();
        const filePath = path_1.default.join(rootDir, constants_1.CUSTOMIZATIONS_FILE_NAME);
        if (!graceful_fs_1.default.existsSync(filePath)) {
            graceful_fs_1.default.mkdirSync(path_1.default.dirname(filePath), { recursive: true });
            graceful_fs_1.default.writeFileSync(filePath, JSON.stringify({ customizations: [], webhooks: [] }, null, 2), "utf-8");
            return { customizations: [], webhooks: [] };
        }
        console.log("Reading:", filePath);
        const raw = graceful_fs_1.default.readFileSync(filePath, "utf-8");
        try {
            const parsed = JSON.parse(raw);
            // Backwards compatibility: if file is a plain array, treat as customizations only
            if (Array.isArray(parsed)) {
                return { customizations: parsed, webhooks: [] };
            }
            return {
                customizations: parsed.customizations ?? [],
                webhooks: parsed.webhooks ?? [],
            };
        }
        catch (e) {
            console.error("Failed to parse " + constants_1.CUSTOMIZATIONS_FILE_NAME, e);
            graceful_fs_1.default.mkdirSync(path_1.default.dirname(filePath), { recursive: true });
            graceful_fs_1.default.writeFileSync(filePath, JSON.stringify({ customizations: [], webhooks: [] }, null, 2), "utf-8");
            return { customizations: [], webhooks: [] };
        }
    }
    writeFile() {
        const rootDir = (0, file_handler_1.findProjectRoot)();
        const filePath = path_1.default.join(rootDir, constants_1.CUSTOMIZATIONS_FILE_NAME);
        console.log("Writing:", filePath);
        graceful_fs_1.default.mkdirSync(path_1.default.dirname(filePath), { recursive: true });
        const data = {
            customizations: this.customizations,
            webhooks: this.webhooks,
        };
        graceful_fs_1.default.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
        // Before start, ServerMounter.init() writes the types once with every
        // customization applied. Writing intermediate states here would change the
        // file on each boot and make watch mode restart forever.
        if (!this.serverMounter.server)
            return;
        try {
            const result = (0, types_generator_1.generateDbManagerTypes)(serverMounter_1.default.instance.schemaDetails, {
                outDir: constants_1.ADMIN_DIR_NAME,
                fileName: "types.ts",
                preferRequireMain: true,
                banner: "Derived from schemaDetails + customizations.json",
                customizations: this.customizations,
                skipIfUnchanged: true,
            });
            console.log(`Types ${result.written ? "written" : "up-to-date"}: ${result.filePath}`);
        }
        catch (e) {
            console.error("Failed to generate types.ts:", e);
        }
    }
    // ─── Customizations ───
    addCustomization(customization) {
        const existingCustomization = this.customizations.find((c) => c.name === customization.name);
        if (existingCustomization) {
            console.log("Existing customization found", existingCustomization.columns.length);
            existingCustomization.customization = customization.customization;
        }
        else {
            const table = this.serverMounter.schemaDetails.tables.find((t) => t.name === customization.name);
            if (table) {
                table.columns.forEach((c) => {
                    customization.columns.push({
                        name: c.name,
                        customization: constants_1.EMPTY_COLUMN_CUSTOMIZATION,
                    });
                });
            }
            this.customizations.push(customization);
        }
        this.writeFile();
        return this.getCustomization(customization.name);
    }
    addColumnCustomization(table, column, customization) {
        const existingCustomization = this.customizations.find((c) => c.name === table);
        if (existingCustomization) {
            const columnCustomization = existingCustomization.columns.find((c) => c.name === column);
            if (columnCustomization) {
                columnCustomization.customization = {
                    ...columnCustomization.customization,
                    ...customization,
                };
            }
            else {
                existingCustomization.columns.push({
                    name: column,
                    customization: { ...constants_1.EMPTY_COLUMN_CUSTOMIZATION, ...customization },
                });
            }
        }
        else {
            const tableData = this.serverMounter.schemaDetails.tables.find((t) => t.name === table);
            const customizationData = { name: table, columns: [], customization: constants_1.EMPTY_TABLE_CUSTOMIZATION };
            if (tableData) {
                tableData.columns.forEach((c) => {
                    if (c.name === column) {
                        customizationData.columns.push({
                            name: c.name,
                            customization: {
                                ...constants_1.EMPTY_COLUMN_CUSTOMIZATION,
                                ...customization,
                            },
                        });
                    }
                    else {
                        customizationData.columns.push({
                            name: c.name,
                            customization: constants_1.EMPTY_COLUMN_CUSTOMIZATION,
                        });
                    }
                });
            }
            this.customizations.push(customizationData);
        }
        this.writeFile();
        return this.getCustomization(table);
    }
    getCustomization(modelName) {
        return (this.customizations.find((c) => c.name === modelName) ?? {
            name: modelName,
            customization: constants_1.EMPTY_TABLE_CUSTOMIZATION,
            columns: this.serverMounter.schemaDetails.tables
                .find((t) => t.name === modelName)
                ?.columns.map((c) => ({
                name: c.name,
                customization: constants_1.EMPTY_COLUMN_CUSTOMIZATION,
            })) ?? [],
        });
    }
    getAll() {
        return this.customizations;
    }
    // ─── Webhooks ───
    getWebhooks() {
        return this.webhooks;
    }
    setWebhooks(webhooks) {
        this.webhooks = webhooks;
        this.writeFile();
    }
}
exports.CustomizationStore = CustomizationStore;
_a = CustomizationStore;
_CustomizationStore_CustomizationStore = { value: void 0 };
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY3VzdG9taXphdGlvblN0b3JlLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiLi4vLi4vLi4vc3JjL2luYy9jb3JlL2N1c3RvbWl6YXRpb25TdG9yZS50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7Ozs7Ozs7Ozs7Ozs7Ozs7QUFHQSxrREFLNEI7QUFDNUIsZ0RBQXdCO0FBQ3hCLDhEQUE2QjtBQUM3QixtRUFBdUU7QUFDdkUsb0VBQTRDO0FBQzVDLHdEQUF3RDtBQW1CeEQsTUFBYSxrQkFBa0I7SUFBL0I7UUFFVSxtQkFBYyxHQUNwQixFQUFFLENBQUM7UUFDRyxhQUFRLEdBQW9CLEVBQUUsQ0FBQztRQUMvQixrQkFBYSxHQUFrQix1QkFBYSxDQUFDLFFBQVEsQ0FBQztJQXlOaEUsQ0FBQztJQXZOQyxNQUFNLEtBQUssUUFBUTtRQUNqQixJQUFJLENBQUMsdUJBQUEsSUFBSSxrREFBb0IsRUFBRSxDQUFDO1lBQzlCLHVCQUFBLElBQUksTUFBdUIsSUFBSSxFQUFrQixFQUFFLDhDQUFBLENBQUM7UUFDdEQsQ0FBQztRQUNELE9BQU8sdUJBQUEsSUFBSSxrREFBb0IsQ0FBQztJQUNsQyxDQUFDO0lBRU0sSUFBSTtRQUNULE1BQU0sSUFBSSxHQUFHLElBQUksQ0FBQyxRQUFRLEVBQUUsQ0FBQztRQUM3QixJQUFJLENBQUMsY0FBYyxHQUFHLElBQUksQ0FBQyxjQUFjLENBQUM7UUFDMUMsSUFBSSxDQUFDLFFBQVEsR0FBRyxJQUFJLENBQUMsUUFBUSxDQUFDO0lBQ2hDLENBQUM7SUFFTyxRQUFRO1FBQ2QsTUFBTSxPQUFPLEdBQUcsSUFBQSw4QkFBZSxHQUFFLENBQUM7UUFDbEMsTUFBTSxRQUFRLEdBQUcsY0FBSSxDQUFDLElBQUksQ0FBQyxPQUFPLEVBQUUsb0NBQXdCLENBQUMsQ0FBQztRQUU5RCxJQUFJLENBQUMscUJBQUUsQ0FBQyxVQUFVLENBQUMsUUFBUSxDQUFDLEVBQUUsQ0FBQztZQUM3QixxQkFBRSxDQUFDLFNBQVMsQ0FBQyxjQUFJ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