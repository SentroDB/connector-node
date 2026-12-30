import type { ColumnName } from "../types/modelCustomizer";
import DBManagerTypes from "@sentrodb/connector-node-types";
import type { WebhookConfig } from "../types/webhook";
export declare class CustomizationStore {
    #private;
    private customizations;
    private webhooks;
    private serverMounter;
    private loaded;
    /** Ids of code-defined segments from the saved file, by table and slug */
    private savedSegmentIds;
    static get instance(): CustomizationStore;
    load(): void;
    /**
     * Customizers run before `load()`, so every access goes through here;
     * otherwise their first write would replace the saved file.
     */
    private ensureLoaded;
    /**
     * Code is the source of truth for what it defines, and customizers add it
     * again on every start. Dropping the saved copy avoids duplicates and
     * removes definitions that were deleted from the code.
     */
    private dropCodeDefined;
    /** Id the segment had before the restart, so references to it stay valid. */
    getSavedSegmentId(table: DBManagerSchema.TableName, slug: string): string | undefined;
    private readFile;
    private writeFile;
    addCustomization(customization: DBManagerTypes.Customization<DBManagerSchema.TableName>): DBManagerTypes.Customization<string>;
    addColumnCustomization<T extends DBManagerSchema.TableName>(table: T, column: ColumnName<T>, customization: Partial<DBManagerTypes.CustomColumn>): DBManagerTypes.Customization<string>;
    getCustomization(modelName: DBManagerSchema.TableName): DBManagerTypes.Customization<DBManagerSchema.TableName>;
    getAll(): DBManagerTypes.Customization<DBManagerSchema.TableName>[];
    getWebhooks(): WebhookConfig[];
    setWebhooks(webhooks: WebhookConfig[]): void;
}
//# sourceMappingURL=customizationStore.d.ts.map