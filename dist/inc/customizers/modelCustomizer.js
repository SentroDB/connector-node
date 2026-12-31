"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.slugify = exports.ModelCustomizer = void 0;
const customizationStore_1 = require("../core/customizationStore");
const action_registry_1 = require("../services/action-registry");
const integration_registry_1 = require("../services/integration-registry");
const action_input_1 = require("../utils/action-input");
const helpers_1 = require("../utils/helpers");
Object.defineProperty(exports, "slugify", { enumerable: true, get: function () { return helpers_1.slugify; } });
class ModelCustomizer {
    constructor(table) {
        this.table = table;
        this.writers = new Map();
        /* --------------------- Hooks ----------------------- */
        this.before = new Map();
        this.after = new Map();
        /* ----------------- Customization Methods ------------- */
        this.customizationStore = customizationStore_1.CustomizationStore.instance;
        /* ----------------- Action Registries ------------- */
        this.actionRegistry = action_registry_1.ActionRegistry.instance;
        /* ----------------- Integrations ------------- */
        this.integrations = integration_registry_1.IntegrationRegistry.instance;
    }
    replaceFieldWriting(field, handler) {
        this.writers.set(field, handler);
        return this;
    }
    async applyFieldWriters(payload, ctx) {
        if (!this.writers.size)
            return payload;
        const out = { ...payload };
        for (const [key, value] of Object.entries(payload)) {
            const writer = this.writers.get(key);
            if (!writer)
                continue;
            const patch = await writer(value, ctx);
            if (patch && typeof patch === "object")
                Object.assign(out, patch);
        }
        return out;
    }
    onBefore(op, handler) {
        const arr = this.before.get(op) ?? [];
        arr.push(handler);
        this.before.set(op, arr);
        return this;
    }
    onAfter(op, hook) {
        const list = this.after.get(op) ?? [];
        list.push(hook);
        this.after.set(op, list);
        return this;
    }
    async runBefore(op, payload, ctx) {
        const handlers = this.before.get(op) ?? [];
        let current = payload;
        for (const h of handlers) {
            const next = await h(current, ctx);
            if (next !== undefined)
                current = next;
        }
        return current;
    }
    async runAfter(op, result, ctx) {
        const list = this.after.get(op) ?? [];
        let out = (0, helpers_1.toArray)(result);
        for (const h of list) {
            const maybe = await h(out, ctx);
            if (typeof maybe !== "undefined") {
                out = (0, helpers_1.toArray)(maybe);
            }
        }
        return out;
    }
    /**
     * Rename the table/model
     * @param name - The new display name for the table
     * @returns this for method chaining
     */
    rename(name) {
        const customization = this.customizationStore.getCustomization(this.table);
        this.customizationStore.addCustomization({
            ...customization,
            customization: {
                ...customization.customization,
                rename: name,
            },
        });
        return this;
    }
    /**
     * Rename a column
     * @param columnName - The column to rename
     * @param name - The new display name for the column
     * @returns this for method chaining
     */
    renameColumn(columnName, name) {
        this.customizationStore.addColumnCustomization(this.table, columnName, { rename: name });
        return this;
    }
    /**
     * Add a display field with a callback function
     * @param name - The name of the display field
     * @param callback - Function that receives record data and returns the display value
     * @returns this for method chaining
     */
    addDisplayField(name, callback) {
        const customization = this.customizationStore.getCustomization(this.table);
        const displayFields = customization.customization.displayFields || [];
        this.customizationStore.addCustomization({
            ...customization,
            customization: {
                ...customization.customization,
                displayFields: [
                    ...displayFields,
                    { name, callback },
                ],
            },
        });
        return this;
    }
    /**
     * Register a table action that operates on multiple records
     * @param id - The id of the action (no spaces or special characters)
     * @param label - The display label for the action
     * @param callback - Function that receives array of records and performs the action
     * @param options.segmentId - If set, action only appears in this segment
     * @param options.fields - Asked in a dialog first; the answers are the callback's last argument
     * @returns this for method chaining
     */
    registerTableAction(id, label, callback, options) {
        this.actionRegistry.registerTableAction(this.table, id, (request, records, db, input) => callback(request, records, db, (0, action_input_1.parseActionInput)(options?.fields ?? [], input)), options?.segmentId);
        const customization = this.customizationStore.getCustomization(this.table);
        const tableActions = customization.customization.tableActions || [];
        this.customizationStore.addCustomization({
            ...customization,
            customization: {
                ...customization.customization,
                tableActions: [
                    ...tableActions,
                    {
                        id,
                        label,
                        ...(options?.segmentId ? { segmentId: options.segmentId } : {}),
                        ...(options?.fields?.length ? { fields: options.fields } : {}),
                    },
                ],
            },
        });
        return this;
    }
    /**
     * Register a detail/record action that operates on a single record
     * @param id - The id of the action (no spaces or special characters)
     * @param label - The display label for the action
     * @param callback - Function that receives a single record and performs the action
     * @param options.segmentId - If set, action only appears in this segment
     * @param options.fields - Asked in a dialog first; the answers are the callback's last argument
     * @returns this for method chaining
     */
    registerDetailAction(id, label, callback, options) {
        this.actionRegistry.registerDetailAction(this.table, id, (request, record, db, input) => callback(request, record, db, (0, action_input_1.parseActionInput)(options?.fields ?? [], input)), options?.segmentId);
        const customization = this.customizationStore.getCustomization(this.table);
        const recordActions = customization.customization.recordActions || [];
        this.customizationStore.addCustomization({
            ...customization,
            customization: {
                ...customization.customization,
                recordActions: [
                    ...recordActions,
                    {
                        id,
                        label,
                        ...(options?.segmentId ? { segmentId: options.segmentId } : {}),
                        ...(options?.fields?.length ? { fields: options.fields } : {}),
                    },
                ],
            },
        });
        return this;
    }
    /**
     * Register a table or detail action.
     * @param input.segment - Only offer the action in this segment: the value returned
     *   by `createSegment`, or a slug. Throws if no segment has that slug.
     * @param input.segmentId - Same as `segment`, by raw segment id
     * @param input.fields - Asked in a dialog before the action runs. The answers are
     *   validated and passed to the callback as `input`.
     */
    addAction({ type, id, label, callback, segment, segmentId, fields, }) {
        if (typeof segment === "string") {
            const found = this.getSegment(segment);
            if (!found) {
                throw new Error(`Action "${id}": table "${this.table}" has no segment "${segment}". Create the segment before the action.`);
            }
            segmentId = found.id;
        }
        else if (segment) {
            segmentId = segment.id;
        }
        if (type === "table") {
            return this.registerTableAction(id, label, callback, { segmentId, fields });
        }
        else {
            return this.registerDetailAction(id, label, callback, { segmentId, fields });
        }
    }
    /* ----------------- Segments ------------- */
    /**
     * Create a new segment for this table. Code is the source of truth: a saved
     * segment with the same slug is replaced, including edits made in the UI.
     * @param input.name - Display name (required)
     * @param input.conditions - AND-merged WHERE conditions (defaults to [])
     * @param input.orderBy - Default row sort; a sort chosen by the user takes precedence
     * @param input.columns - Columns shown in the table view, in this order (defaults to all).
     *   Display only: the API still returns every column.
     * @param input.icon - Lucide icon name in kebab-case, e.g. "circle-check"
     * @param input.visibility - "visible" | "hidden" (defaults to "visible")
     * @param input.slug - Optional explicit slug; auto-generated from name if omitted
     * @returns the created Segment
     */
    createSegment(input) {
        const customization = this.customizationStore.getCustomization(this.table);
        const segments = [
            ...(customization.customization.segments ?? []),
        ].sort((a, b) => a.order - b.order);
        const fromCode = segments.filter((s) => s.source === "code");
        const slug = (0, helpers_1.uniqueSlug)(input.slug ?? input.name, fromCode.map((s) => s.slug));
        const fromUi = segments.filter((s) => s.source !== "code" && s.slug !== slug);
        const segment = {
            id: this.customizationStore.getSavedSegmentId(this.table, slug) ?? (0, helpers_1.randomId)(),
            slug,
            name: input.name,
            conditions: (input.conditions ?? []),
            ...(input.orderBy ? { orderBy: input.orderBy } : {}),
            ...(input.columns ? { columns: input.columns } : {}),
            ...(input.icon ? { icon: input.icon } : {}),
            visibility: input.visibility ?? "visible",
            order: fromCode.length,
            source: "code",
        };
        this.customizationStore.addCustomization({
            ...customization,
            customization: {
                ...customization.customization,
                // Segments from code come first, in the order they are defined
                segments: [...fromCode, segment, ...fromUi].map((s, i) => ({ ...s, order: i })),
            },
        });
        return segment;
    }
    /**
     * Update a segment by slug. Slug itself can be changed via `patch.slug`
     * (will be re-slugified and de-duplicated against other segments).
     */
    updateSegment(slug, patch) {
        const customization = this.customizationStore.getCustomization(this.table);
        const segments = customization.customization.segments ?? [];
        const idx = segments.findIndex((s) => s.slug === slug);
        if (idx === -1)
            return null;
        const others = segments.filter((_, i) => i !== idx).map((s) => s.slug);
        const nextSlug = patch.slug
            ? (0, helpers_1.uniqueSlug)(patch.slug, others)
            : segments[idx].slug;
        const updated = {
            ...segments[idx],
            ...patch,
            slug: nextSlug,
        };
        const nextSegments = [...segments];
        nextSegments[idx] = updated;
        this.customizationStore.addCustomization({
            ...customization,
            customization: {
                ...customization.customization,
                segments: nextSegments,
            },
        });
        return updated;
    }
    deleteSegment(slug) {
        const customization = this.customizationStore.getCustomization(this.table);
        const segments = customization.customization.segments ?? [];
        const next = segments.filter((s) => s.slug !== slug);
        if (next.length === segments.length)
            return false;
        this.customizationStore.addCustomization({
            ...customization,
            customization: {
                ...customization.customization,
                segments: next.map((s, i) => ({ ...s, order: i })),
            },
        });
        return true;
    }
    /** Reorder segments by providing the desired slug order. Unknown slugs are ignored. */
    reorderSegments(slugs) {
        const customization = this.customizationStore.getCustomization(this.table);
        const segments = customization.customization.segments ?? [];
        const bySlug = new Map(segments.map((s) => [s.slug, s]));
        const ordered = [];
        slugs.forEach((slug, i) => {
            const seg = bySlug.get(slug);
            if (seg) {
                ordered.push({ ...seg, order: i });
                bySlug.delete(slug);
            }
        });
        // Append any segments not mentioned in the reorder list
        let nextOrder = ordered.length;
        bySlug.forEach((seg) => {
            ordered.push({ ...seg, order: nextOrder++ });
        });
        this.customizationStore.addCustomization({
            ...customization,
            customization: {
                ...customization.customization,
                segments: ordered,
            },
        });
        return ordered;
    }
    getSegment(slug) {
        const customization = this.customizationStore.getCustomization(this.table);
        return customization.customization.segments?.find((s) => s.slug === slug);
    }
    listSegments() {
        const customization = this.customizationStore.getCustomization(this.table);
        return [...(customization.customization.segments ?? [])].sort((a, b) => a.order - b.order);
    }
    /**
     * Retrieve a registered integration by ID
     * @param id - The integration ID
     * @returns The integration instance or undefined if not found
     */
    using(id) {
        return this.integrations.get(id);
    }
    /**
     * Check if an integration is registered
     * @param id - The integration ID
     * @returns true if the integration exists, false otherwise
     */
    hasIntegration(id) {
        return this.integrations.has(id);
    }
    /**
     * List all registered integration IDs
     * @returns Array of all integration IDs
     */
    listIntegrations() {
        return this.integrations.getAllIds();
    }
}
exports.ModelCustomizer = ModelCustomizer;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoibW9kZWxDdXN0b21pemVyLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiLi4vLi4vLi4vc3JjL2luYy9jdXN0b21pemVycy9tb2RlbEN1c3RvbWl6ZXIudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7O0FBTUEsbUVBQWdFO0FBQ2hFLGlFQUE2RDtBQUM3RCwyRUFBdUU7QUFjdkUsd0RBQTZGO0FBQzdGLDhDQUEwRTtBQXNjakUsd0ZBdGNVLGlCQUFPLE9Bc2NWO0FBcGNoQixNQUFhLGVBQWU7SUFDMUIsWUFBNEIsS0FBUTtRQUFSLFVBQUssR0FBTCxLQUFLLENBQUc7UUFFNUIsWUFBTyxHQUFHLElBQUksR0FBRyxFQUErQixDQUFDO1FBcUJ6RCx5REFBeUQ7UUFDakQsV0FBTSxHQUFHLElBQUksR0FBRyxFQUE4QyxDQUFDO1FBQy9ELFVBQUssR0FBRyxJQUFJLEdBQUcsRUFBNkMsQ0FBQztRQStDckUsMkRBQTJEO1FBQ25ELHVCQUFrQixHQUFHLHVDQUFrQixDQUFDLFFBQVEsQ0FBQztRQStEekQsdURBQXVEO1FBQy9DLG1CQUFjLEdBQUcsZ0NBQWMsQ0FBQyxRQUFRLENBQUM7UUEyUmpELGtEQUFrRDtRQUMxQyxpQkFBWSxHQUFHLDBDQUFtQixDQUFDLFFBQVEsQ0FBQztJQXJhWixDQUFDO0lBR3pDLG1CQUFtQixDQUEwQixLQUFRLEVBQUUsT0FBMEI7UUFDL0UsSUFBSSxDQUFDLE9BQU8sQ0FBQyxHQUFHLENBQUMsS0FBSyxFQUFFLE9BQThCLENBQUMsQ0FBQztRQUN4RCxPQUFPLElBQUksQ0FBQztJQUNkLENBQUM7SUFFRCxLQUFLLENBQUMsaUJBQWlCLENBQ3JCLE9BQWdDLEVBQ2hDLEdBQXdDO1FBRXhDLElBQUksQ0FBQyxJQUFJLENBQUMsT0FBTyxDQUFDLElBQUk7WUFBRSxPQUFPLE9BQU8sQ0FBQztRQUN2QyxNQUFNLEdBQUcsR0FBRyxFQUFFLEdBQUcsT0FBTyxFQUFFLENBQUM7UUFDM0IsS0FBSyxNQUFNLENBQUMsR0FBRyxFQUFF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