# L022-some

`some x, y` declares locals for the rest of the body (and the rule head). The declaration literal always holds;
the `locals` stage (L012-assign) raises OPA's declaration errors and renames the declared names apart on a copy
of the program. Because the program that runs keeps source names, this leaf's evaluator drops any outer binding
of a declared name, so the local starts unbound and shadows what the name meant outside.

A declared variable can be bound by a ref that iterates over it in a later literal, as in
`some foo; foo == input.foos[foo]`. The call evaluator therefore runs core/iteration.js `ready` over a call's
arguments first, the same step the collections leaf runs for composite terms. `=` and `:=` are left to their own
leaves.

## Handing over to `some … in`

When the literal is a `some … in`, this leaf's parse function calls the `some in` registry entry (L024-some-in)
with `(p, start)`: `start` is the `some` token and the parser is positioned just after it, so that entry reads
the key/value patterns, the `in` and the domain itself and returns the `SomeIn` literal. Until L024 lands, its
stub throws not-implemented and the parser core's fallback reads the simple variable forms.
