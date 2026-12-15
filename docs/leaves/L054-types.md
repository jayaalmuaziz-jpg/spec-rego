# L054-types

`is_array`, `is_boolean`, `is_null`, `is_number`, `is_object`, `is_set`, `is_string`, `type_name`
(DESIGN.md "Leaves", weight 2, parents L014-collections). Owns `src/builtins/types.js`,
`test/L054-types*.js`, this file.

## Semantics (OPA v1.23.0)

Each `is_*` takes one operand of any type and answers whether it is of that type; no operand is
refused and none of them raises a builtin error, in strict mode either. `type_name` answers OPA's
name of the operand's type: `null`, `boolean`, `number`, `string`, `array`, `object` or `set`.
An undefined operand leaves the call undefined before the builtin runs, as in OPA.

The readings are core/value.js's own (`isArray`, `isBoolean`, `isNumber`, `isObject`, `isSet`,
`isString`, `typeName` over null, booleans, RegoNumber, strings, arrays, RegoObject, RegoSet);
`is_null` is identity with null. Empty array/object/set are still their types; `set()` is a set,
`{}` an object.

## Verification

- `examples/L054-types.json`: 28/28 pass on base 45fe1dd (ex1 short-circuits before `count`).
- `test/L054-types.js`: type_name and every is_* over all seven types (empty collections and
  `set()` included), output-argument form, bare-expression false-is-undefined, undefined operand.
- Full suite: no new regressions against base.
