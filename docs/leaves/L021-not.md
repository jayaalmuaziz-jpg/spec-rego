# L021-not

`not expr` and `not { ... }` hold when the inner literal or body has no successful evaluation
under the bindings made around it. Undefined and `false` therefore make negation hold, while any
holding inner evaluation makes it fail. Bindings made while trying the inner side do not escape.

A builtin error inside the negation makes the inner side undefined in ordinary evaluation and is
reported in strict-builtin-errors evaluation. `with` modifiers on the negated literal are applied
by the existing `with` evaluation before the negation is tested.

Before L031-safety lands, this leaf also moves a negated literal after a later positive literal in
the same body when that literal binds a variable used under the negation, matching OPA's safety
reordering for cases such as `not a = f(1); a = f(2)`.
