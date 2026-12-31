import { RequestValidationError } from "./write-guards";

/** A question asked in a dialog before an action runs. */
export type ActionField<N extends string = string, V extends string = string> =
  | {
      name: N;
      label: string;
      type: "select";
      options: ReadonlyArray<{ value: V; label: string }>;
      required?: boolean;
    }
  | { name: N; label: string; type: "text"; required?: boolean };

/** Answers by field name. Optional fields left empty are missing. */
export type ActionInput<F extends ActionField> = {
  [K in F as K["name"]]: K extends { options: ReadonlyArray<{ value: infer V }> } ? V : string;
};

/** Check the answers sent by the client against the action's fields. */
export function parseActionInput(
  fields: readonly ActionField[],
  raw: unknown
): Record<string, string> {
  const answers = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const input: Record<string, string> = {};

  for (const field of fields) {
    const value = Object.prototype.hasOwnProperty.call(answers, field.name)
      ? answers[field.name]
      : undefined;
    if (value === undefined || value === null || (typeof value === "string" && !value.trim())) {
      if (field.required) throw new RequestValidationError(`${field.label} is required`);
      continue;
    }
    if (
      typeof value !== "string" ||
      (field.type === "select" && !field.options.some((o) => o.value === value))
    ) {
      throw new RequestValidationError(`Invalid value for ${field.label}`);
    }
    input[field.name] = value;
  }
  return input;
}
