"use strict";
/**
 * Pure request guards for the dynamic table routes. They only look at the
 * schema metadata, so they can be unit-tested without a database.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_DELETE_RECORDS = exports.RequestValidationError = void 0;
exports.getPrimaryKeyColumns = getPrimaryKeyColumns;
exports.getPhysicalColumnNames = getPhysicalColumnNames;
exports.omitComputedColumns = omitComputedColumns;
exports.assertKnownColumns = assertKnownColumns;
exports.buildPrimaryKeyWheres = buildPrimaryKeyWheres;
exports.assertValidWhere = assertValidWhere;
exports.assertValidConditions = assertValidConditions;
/** Thrown for requests the client got wrong. Routes turn it into a 400. */
class RequestValidationError extends Error {
    constructor(message) {
        super(message);
        this.status = 400;
        this.name = "RequestValidationError";
    }
}
exports.RequestValidationError = RequestValidationError;
exports.MAX_DELETE_RECORDS = 500;
const isPlainObject = (value) => !!value && typeof value === "object" && !Array.isArray(value);
const isKeyValue = (value) => (typeof value === "string" && value.length > 0) ||
    (typeof value === "number" && Number.isFinite(value)) ||
    typeof value === "bigint" ||
    typeof value === "boolean";
function getPrimaryKeyColumns(table) {
    return table.columns.filter((c) => c.primary_key && !c.isMany).map((c) => c.name);
}
/** Columns that exist as real SQL columns on the table. */
function getPhysicalColumnNames(table) {
    return new Set(table.columns.filter((c) => !c.isMany).map((c) => c.name));
}
/**
 * Drop columns the database calculates itself (GENERATED ALWAYS AS ...). Edit
 * forms send the whole record back, and the database rejects any update that
 * assigns such a column, even with its current value.
 */
function omitComputedColumns(table, payload) {
    const computed = new Set(table.columns
        .filter((c) => c.isGenerated && c.generatedType === "none" && !c.autoincrement)
        .map((c) => c.name));
    return Object.fromEntries(Object.entries(payload).filter(([name]) => !computed.has(name)));
}
/**
 * Reject any name that is not a column of the table. `allowed` decides which
 * columns count (e.g. M2M synthetic columns are valid in a write payload but
 * not in a where clause).
 */
function assertKnownColumns(table, names, context, allowed = new Set(table.columns.map((c) => c.name))) {
    for (const name of names) {
        if (typeof name !== "string" || !allowed.has(name)) {
            throw new RequestValidationError(`Unknown column "${String(name)}" in ${context} for table "${table.name}".`);
        }
    }
}
/**
 * Turn the body of a delete request into one primary-key `where` per record.
 *
 * - the table must have a primary key
 * - every record must carry every primary-key column with a scalar value
 * - nothing else in the record is used, so a delete can never be matched on
 *   arbitrary fields and can never hit more than the row the key identifies
 *
 * Throws before anything is executed, so a bad record in a batch means no
 * record of that batch is deleted.
 */
function buildPrimaryKeyWheres(table, records) {
    if (!Array.isArray(records) || records.length === 0) {
        throw new RequestValidationError("No records provided");
    }
    if (records.length > exports.MAX_DELETE_RECORDS) {
        throw new RequestValidationError(`Too many records: at most ${exports.MAX_DELETE_RECORDS} can be deleted per request.`);
    }
    const primaryKeys = getPrimaryKeyColumns(table);
    if (!primaryKeys.length) {
        throw new RequestValidationError(`Table "${table.name}" has no primary key, so its records cannot be deleted through this endpoint.`);
    }
    const seen = new Set();
    const wheres = [];
    records.forEach((record, index) => {
        if (!isPlainObject(record)) {
            throw new RequestValidationError(`Record at index ${index} is not an object.`);
        }
        const where = {};
        for (const column of primaryKeys) {
            const value = record[column];
            if (!isKeyValue(value)) {
                throw new RequestValidationError(`Record at index ${index} is missing a value for primary key column "${column}".`);
            }
            where[column] = value;
        }
        const identity = JSON.stringify(primaryKeys.map((column) => [typeof where[column], String(where[column])]));
        if (seen.has(identity))
            return;
        seen.add(identity);
        wheres.push(where);
    });
    return wheres;
}
/**
 * Validate an equality `where` object: non-empty, known physical columns,
 * scalar (or null) values only.
 */
function assertValidWhere(table, where, context, { required }) {
    if (where === undefined || where === null) {
        if (required) {
            throw new RequestValidationError(`Refusing to ${context} without a \`where\` clause — this would affect every row.`);
        }
        return;
    }
    if (!isPlainObject(where)) {
        throw new RequestValidationError(`\`where\` must be an object.`);
    }
    const keys = Object.keys(where);
    if (required && keys.length === 0) {
        throw new RequestValidationError(`Refusing to ${context} without a \`where\` clause — this would affect every row.`);
    }
    assertKnownColumns(table, keys, "where", getPhysicalColumnNames(table));
    for (const key of keys) {
        const value = where[key];
        if (value !== null && typeof value === "object") {
            throw new RequestValidationError(`Value for "${key}" in where must be a scalar.`);
        }
        if (value === undefined) {
            throw new RequestValidationError(`Value for "${key}" in where is missing.`);
        }
    }
}
/** Validate the `conditions` array of a read request. */
function assertValidConditions(table, conditions) {
    if (conditions === undefined || conditions === null)
        return;
    if (!Array.isArray(conditions)) {
        throw new RequestValidationError("`conditions` must be an array.");
    }
    const physical = getPhysicalColumnNames(table);
    for (const condition of conditions) {
        if (!isPlainObject(condition)) {
            throw new RequestValidationError("Each condition must be an object.");
        }
        assertKnownColumns(table, [condition.column], "conditions", physical);
    }
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoid3JpdGUtZ3VhcmRzLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiLi4vLi4vLi4vc3JjL2luYy91dGlscy93cml0ZS1ndWFyZHMudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IjtBQUFBOzs7R0FHRzs7O0FBcUNILG9EQUVDO0FBR0Qsd0RBRUM7QUFPRCxrREFVQztBQU9ELGdEQWFDO0FBYUQsc0RBZ0RDO0FBTUQsNENBbUNDO0FBR0Qsc0RBWUM7QUF0TEQsMkVBQTJFO0FBQzNFLE1BQWEsc0JBQXVCLFNBQVEsS0FBSztJQUcvQyxZQUFZLE9BQWU7UUFDekIsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDO1FBSEQsV0FBTSxHQUFHLEdBQUcsQ0FBQztRQUkzQixJQUFJLENBQUMsSUFBSSxHQUFHLHdCQUF3QixDQUFDO0lBQ3ZDLENBQUM7Q0FDRjtBQVBELHdEQU9DO0FBRVksUUFBQSxrQkFBa0IsR0FBRyxHQUFHLENBQUM7QUFFdEMsTUFBTSxhQUFhLEdBQUcsQ0FBQyxLQUFjLEVBQW9DLEVBQUUsQ0FDekUsQ0FBQyxDQUFDLEtBQUssSUFBSSxPQUFPLEtBQUssS0FBSyxRQUFRLElBQUksQ0FBQyxLQUFLLENBQUMsT0FBTyxDQUFDLEtBQUssQ0FBQyxDQUFDO0FBRWhFLE1BQU0sVUFBVSxHQUFHLENBQUMsS0FBYyxFQUErQyxFQUFFLENBQ2pGLENBQUMsT0FBTyxLQUFLLEtBQUssUUFBUSxJQUFJLEtBQUssQ0FBQyxNQUFNLEdBQUcsQ0FBQyxDQUFDO0lBQy9DLENBQUMsT0FBTyxLQUFLLEtBQUssUUFBUSxJQUFJLE1BQU0sQ0FBQyxRQUFRLENBQUMsS0FBSyxDQUFDLENBQUM7SUFDckQsT0FBTyxLQUFLLEtBQUssUUFBUTtJQUN6QixPQUFPLEtBQUssS0FBSyxTQUFTLENBQUM7QUFFN0IsU0FBZ0Isb0JBQW9CLENBQUMsS0FBaUI7SUFDcEQsT0FBTyxLQUFLLENBQUMsT0FBTyxDQUFDLE1BQU0sQ0FBQyxDQUFDLENBQUMsRUFBRSxFQUFFLENBQUMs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