# L021-not

`not expr` holds when the expression has no successful evaluation under the bindings made
around it. Undefined and `false` therefore make negation hold, while any holding inner
evaluation makes it fail. Bindings made while trying the inner side do not escape. What OPA's
compiler takes out of a negated expression (nested calls, refs in composites, and the like) is
evaluated outside it, so an undefined or erroring part there leaves the literal undefined; a
builtin error inside the negation is reported in strict-builtin-errors evaluation. `with`
modifiers on the negated literal are applied before the negation is tested.

The explicit body `not { ... }` and the group `not (…)` stand only where the module enables
them (`import future.keywords.not`, `import future.keywords`, or `import rego.v2`). The body
is a scope of its own: locals it declares shadow outer names, it may read variables bound
around it (safety reordering moves it after their producer, and a variable nothing binds is
unsafe), and nothing it binds escapes. Without that import, `not { … }` keeps its plain
reading as a negated set, object or comprehension term.
