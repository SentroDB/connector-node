"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseActionInput = parseActionInput;
const write_guards_1 = require("./write-guards");
/** Check the answers sent by the client against the action's fields. */
function parseActionInput(fields, raw) {
    const answers = (raw && typeof raw === "object" ? raw : {});
    const input = {};
    for (const field of fields) {
        const value = Object.prototype.hasOwnProperty.call(answers, field.name)
            ? answers[field.name]
            : undefined;
        if (value === undefined || value === null || (typeof value === "string" && !value.trim())) {
            if (field.required)
                throw new write_guards_1.RequestValidationError(`${field.label} is required`);
            continue;
        }
        if (typeof value !== "string" ||
            (field.type === "select" && !field.options.some((o) => o.value === value))) {
            throw new write_guards_1.RequestValidationError(`Invalid value for ${field.label}`);
        }
        input[field.name] = value;
    }
    return input;
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiYWN0aW9uLWlucHV0LmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiLi4vLi4vLi4vc3JjL2luYy91dGlscy9hY3Rpb24taW5wdXQudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7QUFtQkEsNENBd0JDO0FBM0NELGlEQUF3RDtBQWtCeEQsd0VBQXdFO0FBQ3hFLFNBQWdCLGdCQUFnQixDQUM5QixNQUE4QixFQUM5QixHQUFZO0lBRVosTUFBTSxPQUFPLEdBQUcsQ0FBQyxHQUFHLElBQUksT0FBTyxHQUFHLEtBQUssUUFBUSxDQUFDLENBQUMsQ0FBQyxHQUFHLENBQUMsQ0FBQyxDQUFDLEVBQUUsQ0FBNEIsQ0FBQztJQUN2RixNQUFNLEtBQUssR0FBMkIsRUFBRSxDQUFDO0lBRXpDLEtBQUssTUFBTSxLQUFLLElBQUksTUFBTSxFQUFFLENBQUM7UUFDM0IsTUFBTSxLQUFLLEdBQUcsTUFBTSxDQUFDLFNBQVMsQ0FBQyxjQUFjLENBQUMsSUFBSSxDQUFDLE9BQU8sRUFBRSxLQUFLLENBQUMsSUFBSSxDQUFDO1lBQ3JFLENBQUMsQ0FBQyxPQUFPLENBQUMsS0FBSyxDQUFDLElBQUksQ0FBQztZQUNyQixDQUFDLENBQUMsU0FBUyxDQUFDO1FBQ2QsSUFBSSxLQUFLLEtBQUssU0FBUyxJQUFJLEtBQUssS0FBSyxJQUFJLElBQUksQ0FBQyxPQUFPLEtBQUssS0FBSyxRQUFRLElBQUksQ0FBQyxLQUFLLENBQUMsSUFBSSxFQUFFLENBQUMsRUFBRSxDQUFDO1lBQzFGLElBQUksS0FBSyxDQUFDLFFBQVE7Z0JBQUUsTUFBTSxJQUFJLHFDQUFzQixDQUFDLEdBQUcsS0FBSyxDQUFDLEtBQUssY0FBYyxDQUFDLENBQUM7WUFDbkYsU0FBUztRQUNYLENBQUM7UUFDRCxJQUNFLE9BQU8sS0FBSyxLQUFLLFFBQVE7WUFDekIsQ0FBQyxLQUFLLENBQUMsSUFBSSxLQUFLLFFBQVEsSUFBSSxDQUFDLEtBQUssQ0FBQyxPQUFPLENBQUMsSUFBSSxDQUFDLENBQUMsQ0FBQyxFQUFFLEVBQUUsQ0FBQyxDQUFDLENBQUMsS0FBSyxLQUFLLEtBQUssQ0FBQyxDQUFDLEVBQzFFLENBQUM7WUFDRCxNQUFNLElBQUkscUNBQXNCLENBQUMscUJBQXFCLEtBQUssQ0FBQyxLQUFLLEVBQUUsQ0FBQyxDQUFDO1FBQ3ZFLENBQUM7UUFDRCxLQUFLLENBQUMsS0FBSyxDQUFDLElBQUksQ0FBQyxHQUFHLEtBQUssQ0FBQztJQUM1QixDQUFDO0lBQ0QsT0FBTyxLQUFLLENBQUM7QUFDZixDQUFDIn0=