import type { Segment, SegmentConditionOperator } from "@sentrodb/connector-node-types";
import { GetDataBody } from "./global";

// export type SchemaRuntime = typeof DBManagerSchema;
export type ColumnName<T extends DBManagerSchema.TableName> =
    DBManagerSchema.ColumnBy<T>;
export type TableNameOf<S> =
    S extends { readonly tableNames: readonly (infer N)[] } ? Extract<N, string> : never;

export type OnAction = "BEFORE" | "AFTER";
export type Operation = "CREATE" | "READ" | "UPDATE" | "DELETE";

export interface BaseContext<T extends DBManagerSchema.TableName, O extends Operation> {
    table: T;
    op: O;
    // Extend later: user, tx, req, etc.
}

export type ListOf<T extends DBManagerSchema.TableName> = DBManagerSchema.ListBy<T>;
export type RowOf<T extends DBManagerSchema.TableName> = DBManagerSchema.RowBy<T>;

type SegmentScalar = string | number | boolean;
type SegmentListOperator = "in" | "notIn";
type SegmentTextOperator = "contains" | "startsWith" | "endsWith";
type SegmentNullOperator = "isNull" | "isNotNull";
type SegmentCompareOperator = Exclude<
    SegmentConditionOperator,
    SegmentListOperator | SegmentTextOperator | SegmentNullOperator
>;

/** Column value usable in a condition; non-scalar columns (e.g. JSON) accept any scalar. */
type SegmentValue<V> =
    unknown extends V ? SegmentScalar :
    [NonNullable<V>] extends [SegmentScalar] ? NonNullable<V> :
    SegmentScalar;

type SegmentColumnValue<T extends DBManagerSchema.TableName, K> =
    SegmentValue<K extends keyof RowOf<T> ? RowOf<T>[K] : unknown>;

/** Segment condition whose `value` is checked against the column and operator. */
export type TypedSegmentCondition<T extends DBManagerSchema.TableName> = {
    [K in Extract<ColumnName<T>, string>]:
        | { column: K; operator: SegmentCompareOperator; value: SegmentColumnValue<T, K> }
        | { column: K; operator: SegmentListOperator; value: Extract<SegmentColumnValue<T, K>, string | number>[] }
        | { column: K; operator: SegmentTextOperator; value: string }
        | { column: K; operator: SegmentNullOperator; value?: null }
}[Extract<ColumnName<T>, string>];

/** Default row sort of a segment, limited to the table's columns. */
export type TypedSegmentOrderBy<T extends DBManagerSchema.TableName> = {
    column: ColumnName<T>;
    /** Defaults to "asc". */
    direction?: "asc" | "desc";
};

/** `Segment` including the fields connector-node-types <= 1.0.6 doesn't declare. */
export type ExtendedSegment = Segment & {
    orderBy?: { column: string; direction?: "asc" | "desc" };
    columns?: string[];
    icon?: string;
    /** Set on segments defined in code; they are rebuilt on every start. */
    source?: "code";
};

/** Payload shapes per operation (adjust to your real types later) */
export type PayloadByOp<T extends DBManagerSchema.TableName, O extends Operation> =
    O extends "CREATE" ? Record<string, unknown> :
    O extends "READ" ? GetDataBody :
    O extends "UPDATE" ? { where: Record<string, unknown>; patch: Record<string, unknown> } :
    O extends "DELETE" ? Array<RowOf<T>> :
    never;

export type ResultArrayByOp<
    T extends DBManagerSchema.TableName,
    O extends Operation
> =
    O extends "READ" ? ListOf<T> :
    O extends "CREATE" ? RowOf<T>[] :
    O extends "UPDATE" ? RowOf<T>[] :
    O extends "DELETE" ? RowOf<T>[] :
    never;

export type BeforeHook<T extends DBManagerSchema.TableName, O extends Operation> =
    (payload: PayloadByOp<T, O>, ctx: BaseContext<T, O>) =>
        Promise<PayloadByOp<T, O> | void> | (PayloadByOp<T, O> | void);

export type AfterHook<
    T extends DBManagerSchema.TableName,
    O extends Operation
> = (result: ResultArrayByOp<T, O>, ctx: BaseContext<T, O>) =>
        void | ResultArrayByOp<T, O> | Promise<void | ResultArrayByOp<T, O>>;

/** Field Writer (from your previous step) */
export type FieldWriter<
    T extends DBManagerSchema.TableName,
    K
> =
    (value: K | unknown, ctx: BaseContext<T, "CREATE" | "UPDATE">) =>
        Promise<Record<string, unknown> | void> | (Record<string, unknown> | void);
