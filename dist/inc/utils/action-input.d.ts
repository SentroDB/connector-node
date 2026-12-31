/** A question asked in a dialog before an action runs. */
export type ActionField<N extends string = string, V extends string = string> = {
    name: N;
    label: string;
    type: "select";
    options: ReadonlyArray<{
        value: V;
        label: string;
    }>;
    required?: boolean;
} | {
    name: N;
    label: string;
    type: "text";
    required?: boolean;
};
/** Answers by field name. Optional fields left empty are missing. */
export type ActionInput<F extends ActionField> = {
    [K in F as K["name"]]: K extends {
        options: ReadonlyArray<{
            value: infer V;
        }>;
    } ? V : string;
};
/** Check the answers sent by the client against the action's fields. */
export declare function parseActionInput(fields: readonly ActionField[], raw: unknown): Record<string, string>;
//# sourceMappingURL=action-input.d.ts.map