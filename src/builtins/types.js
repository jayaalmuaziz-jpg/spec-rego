// L054-types: is_array, is_boolean, is_null, is_number, is_object, is_set, is_string, type_name. Its row is in
// DESIGN.md "Leaves".
//
// OPA's type builtins (topdown/builtins.go: builtinIsArray and friends, builtinTypeName) never fail on a value:
// each is_* answers whether the operand is of that type, for every Rego value, and type_name answers OPA's name
// of the operand's type (ast.ValueName: null, boolean, number, string, array, object, set). The catalogue
// declares every operand `any`, so no operand type is refused and these never throw a builtin error. An
// undefined operand never reaches here: the evaluator leaves the call undefined first, as OPA does.
//
// core/value.js already carries exactly these readings of a value (isArray, isBoolean, isNumber, isObject,
// isSet, isString, typeName over null, booleans, RegoNumber, strings, arrays, RegoObject and RegoSet), so each
// builtin is that reading registered under its catalogue name. is_null is the one with no helper: the operand
// is null itself.

import { defineBuiltin } from '../core/registry.js';
import { isArray, isBoolean, isNumber, isObject, isSet, isString, typeName } from '../core/value.js';

defineBuiltin('is_array', { fn: ([v]) => isArray(v) });
defineBuiltin('is_boolean', { fn: ([v]) => isBoolean(v) });
defineBuiltin('is_null', { fn: ([v]) => v === null });
defineBuiltin('is_number', { fn: ([v]) => isNumber(v) });
defineBuiltin('is_object', { fn: ([v]) => isObject(v) });
defineBuiltin('is_set', { fn: ([v]) => isSet(v) });
defineBuiltin('is_string', { fn: ([v]) => isString(v) });
defineBuiltin('type_name', { fn: ([v]) => typeName(v) });
