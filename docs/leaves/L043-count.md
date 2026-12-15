# L043-count

`count` (DESIGN.md "Leaves", weight 2, parent L014-collections). Owns `src/builtins/count.js`,
`test/L043-count*.js`, this file.

## Semantics (OPA v1.23.0)

`count(x)` is the length of an array, the entry count of an object, the element count of a set,
and for a string the number of Unicode code points (`utf8.RuneCountInString`): an astral
character counts once, a combining mark counts apart from its base. Any other operand throws
`eval_type_error`: `count: operand 1 must be one of {array, object, set, string} but got <type>`
(non-strict evaluation leaves the call undefined instead, per the evaluator). An undefined
operand stays undefined.

## Verification

- `examples/L043-count.json`: 31/34 pass on base 45fe1dd; ex12 needs L027-set-compr, ex29
  `object.union_n`, ex32 L040-numbers-range, none landed on this base.
- `test/L043-count.js`: collections incl. empty and duplicate set elements, code-point strings
  incl. combining marks, output-argument form, strict/non-strict operand errors, undefined operand.
- Full suite: no new regressions against base.
